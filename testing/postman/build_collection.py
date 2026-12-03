"""Deterministically generate/verify a secret-free Postman v2.1 collection covering every API route."""
import argparse
import json
from pathlib import Path
import re

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]

PRE = """if (!pm.variables.get('run_nonce')) {
  const nonce = pm.variables.replaceIn('{{$guid}}');
  pm.variables.set('run_nonce', nonce);
  pm.variables.set('student_email', 'collection-' + nonce + '@example.test');
  pm.variables.set('student_password', 'Exam-' + pm.variables.replaceIn('{{$guid}}'));
  pm.variables.set('replacement_password', 'Changed-' + pm.variables.replaceIn('{{$guid}}'));
  pm.variables.set('event_uuid', pm.variables.replaceIn('{{$guid}}').toLowerCase());
  pm.variables.set('opens_at', new Date(Date.now() - 3600000).toISOString());
  pm.variables.set('closes_at', new Date(Date.now() + 86400000).toISOString());
}
if (pm.request.method !== 'GET' && String(pm.variables.get('allow_mutations')) !== 'true') {
  pm.execution.skipRequest();
}
"""
TESTS = """const type = pm.response.headers.get('Content-Type') || '';
if (type.includes('application/json')) {
  pm.test('Standard JSON envelope', () => {
    const body = pm.response.json();
    pm.expect(Object.keys(body).sort()).to.eql(['data', 'errors', 'message', 'success']);
    pm.expect(body.success).to.eql(pm.response.code < 400);
    pm.expect(body.message).to.be.a('string');
  });
  pm.test('No-store response and correlation ID', () => {
    pm.expect(pm.response.headers.get('Cache-Control')).to.eql('no-store');
    pm.expect(pm.response.headers.get('X-Request-ID')).to.match(/^[a-f0-9]{32}$/);
  });
}
"""


def script(kind, code):
    return {'listen': kind, 'script': {'type': 'text/javascript', 'exec': code.strip().splitlines()}}


def build():
    folders = []

    def folder(name):
        current = {'name': name, 'item': []}
        folders.append(current)
        return current['item']

    def add(items, name, method, endpoint, body=None, auth=None, status=200, required=(), capture='', check='', flag=None, multipart=False):
        request = {'method': method, 'url': '{{base_url}}' + endpoint,
                   'header': [{'key': 'Accept', 'value': 'application/json'}],
                   'auth': {'type': 'bearer', 'bearer': [{'key': 'token', 'value': '{{' + auth + '}}', 'type': 'string'}]} if auth else {'type': 'noauth'},
                   'description': 'Run against a disposable test database. Runtime credentials and IDs are not exported.'}
        if body is not None:
            if multipart:
                request['body'] = {'mode': 'formdata', 'formdata': body}
            else:
                request['header'].append({'key': 'Content-Type', 'value': 'application/json'})
                request['body'] = {'mode': 'raw', 'raw': json.dumps(body, indent=2), 'options': {'raw': {'language': 'json'}}}
        needs = list(required) + ([auth] if auth else [])
        guard = '\n'.join("if (!pm.variables.get('" + key + "')) pm.execution.skipRequest();" for key in needs)
        if flag:
            guard += "\nif (String(pm.variables.get('" + flag + "')) !== 'true') pm.execution.skipRequest();"
        checks = f"pm.test('HTTP {status}', () => pm.response.to.have.status({status}));\n"
        checks += f"if (pm.response.code === {status}) {{\n{capture}\n{check}\n}}"
        events = ([script('prerequest', guard)] if guard else []) + [script('test', checks)]
        items.append({'name': name, 'request': request, 'event': events, 'response': []})

    health = folder('01 Health (safe default)')
    add(health, 'Database readiness', 'GET', '/health', check="pm.test('Database ready', () => pm.expect(pm.response.json().data.status).to.eql('ready'));")
    student = folder('02 Student workflow (creates a temporary Student and attempt)')
    add(student, 'Register generated Student', 'POST', '/auth/register', {'name': 'Collection Learner', 'email': '{{student_email}}', 'password': '{{student_password}}', 'password_confirmation': '{{student_password}}'}, status=201, capture="pm.variables.set('student_id', pm.response.json().data.user.id);")
    session_capture = "const data = pm.response.json().data; pm.variables.set('student_token', data.access_token);"
    add(student, 'Student login', 'POST', '/auth/login', {'email': '{{student_email}}', 'password': '{{student_password}}'}, capture=session_capture)
    add(student, 'Student profile', 'GET', '/auth/me', auth='student_token')
    add(student, 'Update own name', 'PATCH', '/auth/me', {'name': 'Collection Commerce Learner'}, auth='student_token')
    add(student, 'Browse examinations', 'GET', '/exams?per_page=2', auth='student_token', capture="const exam = pm.response.json().data.items.find(item => item.can_start); if (exam) pm.variables.set('exam_id', exam.id);", check="pm.test('Catalog has an available exam', () => pm.expect(pm.variables.get('exam_id')).to.exist);")
    add(student, 'Examination instructions', 'GET', '/exams/{{exam_id}}', auth='student_token', required=['exam_id'])
    start_capture = """const data = pm.response.json().data;
pm.variables.set('student_token', data.session.access_token);
pm.variables.set('attempt_id', data.attempt.id);
pm.variables.set('question_id', data.attempt.questions[0].id);
pm.variables.set('option_id', data.attempt.questions[0].options[0].id);"""
    safe = "pm.test('No answer keys before submission', () => pm.expect(pm.response.text()).not.to.match(/\"(?:correct_option_id|explanation|is_correct|snapshot)\"/));"
    add(student, 'Start examination', 'POST', '/exams/{{exam_id}}/start', {}, auth='student_token', status=201, required=['exam_id'], capture=start_capture, check=safe)
    add(student, 'Resume saved attempt', 'GET', '/attempts/{{attempt_id}}', auth='student_token', required=['attempt_id'], check=safe)
    # IDs are raw numeric JSON substitutions, not strings. Replace the quoted values after serialization.
    answer = {'revision': 1, 'answers': [{'question_id': '{{question_id}}', 'selected_option_id': '{{option_id}}', 'marked_for_review': True}]}
    add(student, 'Save revision one', 'PUT', '/attempts/{{attempt_id}}/answer', answer, auth='student_token', required=['attempt_id', 'question_id', 'option_id'])
    add(student, 'Replay identical revision', 'PUT', '/attempts/{{attempt_id}}/answer', answer, auth='student_token', required=['attempt_id', 'question_id', 'option_id'])
    event_body = {'events': [{'client_event_id': '{{event_uuid}}', 'event_type': 'tab_hidden'}]}
    add(student, 'Record focus event', 'POST', '/attempts/{{attempt_id}}/events', event_body, auth='student_token', required=['attempt_id'])
    add(student, 'Replay identical event', 'POST', '/attempts/{{attempt_id}}/events', event_body, auth='student_token', required=['attempt_id'], check="pm.test('Event replay is deduplicated', () => pm.expect(pm.response.json().data.warning_count).to.eql(1));")
    add(student, 'Recorded activity counts', 'GET', '/attempts/{{attempt_id}}/integrity', auth='student_token', required=['attempt_id'])
    add(student, 'Submit answers', 'POST', '/attempts/{{attempt_id}}/submit', {}, auth='student_token', required=['attempt_id'])
    add(student, 'Replay submission', 'POST', '/attempts/{{attempt_id}}/submit', {}, auth='student_token', required=['attempt_id'])
    add(student, 'Graded result', 'GET', '/attempts/{{attempt_id}}/result', auth='student_token', required=['attempt_id'], check="pm.test('Finalized answer review exists', () => pm.expect(pm.response.json().data.review).to.be.an('array').that.is.not.empty);")
    add(student, 'My results', 'GET', '/my-results?per_page=2', auth='student_token')
    add(student, 'My performance', 'GET', '/my-stats', auth='student_token')
    add(student, 'Change generated Student password', 'POST', '/auth/change-password', {'current_password': '{{student_password}}', 'password': '{{replacement_password}}', 'password_confirmation': '{{replacement_password}}'}, auth='student_token', capture=session_capture + " pm.variables.set('student_password', pm.variables.get('replacement_password'));")
    add(student, 'Anonymous profile is denied', 'GET', '/auth/me', status=401)
    add(student, 'Student cannot enter Admin API', 'GET', '/admin/exams', auth='student_token', status=403)
    add(student, 'Missing attempt stays private', 'GET', '/attempts/999999999', auth='student_token', status=404)

    admin = folder('03 Admin workflow (only its own generated content is removed)')
    add(admin, 'Admin login', 'POST', '/auth/login', {'email': '{{admin_email}}', 'password': '{{admin_password}}'}, required=['admin_email', 'admin_password'], capture="pm.variables.set('admin_token', pm.response.json().data.access_token);")
    add(admin, 'Admin summary', 'GET', '/admin/stats', auth='admin_token')
    add(admin, 'Admin examination catalog', 'GET', '/admin/exams?per_page=2', auth='admin_token')
    exam = {'title': 'Collection practice {{run_nonce}}', 'description': 'Generated collection fixture.', 'instructions': 'Choose one answer.', 'starts_at': '{{opens_at}}', 'ends_at': '{{closes_at}}', 'duration_minutes': 30, 'pass_percentage': '40.00', 'marks_per_question': '2.00', 'negative_marking_enabled': True, 'negative_marks': '0.25', 'status': 'draft'}
    add(admin, 'Create generated draft', 'POST', '/admin/exams', exam, auth='admin_token', status=201, capture="pm.variables.set('owned_exam_id', pm.response.json().data.exam.id);")
    add(admin, 'Read generated draft', 'GET', '/admin/exams/{{owned_exam_id}}', auth='admin_token', required=['owned_exam_id'])
    add(admin, 'Update generated draft', 'PUT', '/admin/exams/{{owned_exam_id}}', {'duration_minutes': 45}, auth='admin_token', required=['owned_exam_id'])
    question = {'exam_id': '{{owned_exam_id}}', 'subject': 'Accountancy', 'difficulty': 'easy', 'prompt': 'Which statement reports financial position?', 'explanation': 'A balance sheet reports assets, liabilities, and equity.', 'options': [{'text': text, 'is_correct': index == 0} for index, text in enumerate(['Balance sheet', 'Sales journal', 'Cash book', 'Trial balance'])]}
    add(admin, 'Create generated question', 'POST', '/admin/questions', question, auth='admin_token', required=['owned_exam_id'], status=201, capture="pm.variables.set('owned_question_id', pm.response.json().data.question.id);")
    add(admin, 'Read generated question', 'GET', '/admin/questions/{{owned_question_id}}', auth='admin_token', required=['owned_question_id'])
    add(admin, 'Update question difficulty', 'PUT', '/admin/questions/{{owned_question_id}}', {'difficulty': 'medium'}, auth='admin_token', required=['owned_question_id'])
    add(admin, 'Browse question library', 'GET', '/admin/questions?exam_id={{owned_exam_id}}&per_page=2', auth='admin_token', required=['owned_exam_id'])
    for mode in ['preview', 'commit']:
        form = [{'key': 'exam_id', 'value': '{{owned_exam_id}}', 'type': 'text'}, {'key': 'mode', 'value': mode, 'type': 'text'}, {'key': 'file', 'src': '{{csv_file}}', 'type': 'file'}]
        add(admin, f'CSV {mode}', 'POST', '/admin/questions/import-csv', form, auth='admin_token', required=['owned_exam_id', 'csv_file'], multipart=True, status=201 if mode == 'commit' else 200, flag='include_csv_commit' if mode == 'commit' else None)
    add(admin, 'Publish generated exam', 'PUT', '/admin/exams/{{owned_exam_id}}', {'status': 'published'}, auth='admin_token', required=['owned_exam_id', 'owned_question_id'])
    add(admin, 'Filter results for generated Student', 'GET', '/admin/results?student_id={{student_id}}&per_page=2&sort=percentage&direction=desc', auth='admin_token', required=['student_id'])
    add(admin, 'Review completed attempt', 'GET', '/admin/results/{{attempt_id}}', auth='admin_token', required=['attempt_id'])
    for fmt in ['csv', 'pdf']:
        check = "pm.test('PDF signature', () => pm.expect(pm.response.text().slice(0, 5)).to.eql('%PDF-'));" if fmt == 'pdf' else "pm.test('CSV header', () => pm.expect(pm.response.text()).to.include('Attempt ID')) ;"
        add(admin, f'Export filtered {fmt.upper()}', 'GET', '/admin/results/export?student_id={{student_id}}&format=' + fmt, auth='admin_token', required=['student_id'], check=check)
    add(admin, 'Find generated Student', 'GET', '/admin/students?search={{student_email}}', auth='admin_token', required=['student_id'])
    for active in [False, True]:
        add(admin, 'Activate generated Student' if active else 'Deactivate generated Student', 'PATCH', '/admin/students/{{student_id}}', {'is_active': active, 'reason': 'Isolated collection access check.'}, auth='admin_token', required=['student_id'])
    add(admin, 'Audit log', 'GET', '/admin/audit-logs?per_page=5', auth='admin_token')
    add(admin, 'Return generated exam to draft', 'PUT', '/admin/exams/{{owned_exam_id}}', {'status': 'draft'}, auth='admin_token', required=['owned_exam_id'])
    add(admin, 'Delete generated question', 'DELETE', '/admin/questions/{{owned_question_id}}', {}, auth='admin_token', required=['owned_question_id', 'owned_exam_id'])
    add(admin, 'Remove generated exam', 'DELETE', '/admin/exams/{{owned_exam_id}}', {}, auth='admin_token', required=['owned_exam_id'])
    recovery = folder('04 Optional recovery examples (manual reset token required)')
    add(recovery, 'Request reset email', 'POST', '/auth/forgot-password', {'email': '{{student_email}}'}, status=202, flag='include_recovery')
    add(recovery, 'Reset password with email token', 'POST', '/auth/reset-password', {'token': '{{reset_token}}', 'password': '{{replacement_password}}', 'password_confirmation': '{{replacement_password}}'}, required=['reset_token'], flag='include_recovery')

    for group in folders:
        for item in group['item']:
            if item['request'].get('body', {}).get('mode') == 'raw':
                raw = item['request']['body']['raw']
                for key in ['question_id', 'option_id', 'owned_exam_id']:
                    raw = raw.replace('"{{' + key + '}}"', '{{' + key + '}}')
                item['request']['body']['raw'] = raw
    collection = {'info': {'_postman_id': '7f90e4cc-169c-4fe5-bbfe-67a593b3228c', 'name': 'Commerce Examination API', 'schema': 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json', 'description': 'Defaults to read-only readiness. Use a disposable database and explicitly enable allow_mutations for full workflows. Passwords/tokens/IDs are local run variables and are not saved. Recovery examples require explicit opt-in and the real email token.'}, 'variable': [{'key': 'base_url', 'value': 'http://127.0.0.1:8000/api/v1'}], 'event': [script('prerequest', PRE), script('test', TESTS)], 'item': folders}
    settings = {'base_url': 'http://127.0.0.1:8000/api/v1', 'allow_mutations': 'false', 'admin_email': '', 'admin_password': '', 'csv_file': '', 'include_csv_commit': 'false', 'include_recovery': 'false', 'reset_token': ''}
    environment = {'id': '908a4ed8-010d-4e5c-915f-ac65a43883e8', 'name': 'Commerce local example — secrets empty', 'values': [{'key': key, 'value': value, 'type': 'secret' if key in ['admin_password', 'reset_token'] else 'default', 'enabled': True} for key, value in settings.items()], '_postman_variable_scope': 'environment'}
    return collection, environment


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    collection, environment = build()
    requests = [item for folder in collection['item'] for item in folder['item']]
    routes = re.findall(r"\$router->add\('([A-Z]+)', '([^']+)'", (ROOT / 'backend/routes/api.php').read_text(encoding='utf-8'))
    for method, route in routes:
        # Numeric API IDs may be literal or a Postman variable. A static /export route must
        # not accidentally satisfy coverage for the distinct /{id} review endpoint.
        segments = [r'(?:\{\{[a-z_]+\}\}|[1-9][0-9]*)' if re.fullmatch(r'\{\w+\}', part)
                    else re.escape(part) for part in route.split('/')]
        pattern = '^' + '/'.join(segments) + '$'
        if not any(item['request']['method'] == method and re.match(pattern, item['request']['url'].removeprefix('{{base_url}}').split('?')[0]) for item in requests):
            raise SystemExit(f'Missing collection request for {method} {route}')
    for name, value in [('Commerce.postman_collection.json', collection), ('Local.postman_environment.json', environment)]:
        content = json.dumps(value, ensure_ascii=False, indent=2) + '\n'
        target = HERE / name
        if args.check:
            if not target.exists() or target.read_text(encoding='utf-8') != content:
                raise SystemExit(f'Generated artifact is stale: {name}')
        else:
            target.write_text(content, encoding='utf-8')
    print(f'{len(requests)} sample requests cover all {len(routes)} API routes; generated artifacts are current.')


if __name__ == '__main__':
    main()
