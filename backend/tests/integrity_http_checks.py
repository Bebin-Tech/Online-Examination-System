"""Real authenticated event logging checks, inside run_auth_smoke.py's isolated database."""
from datetime import datetime, timedelta, timezone
import secrets
import uuid


def run_integrity_checks(call, sql, check, admin_token):
    def account(label):
        password = secrets.token_hex(16)
        email = label + '@example.test'
        registered = call('POST', '/auth/register', {'name': 'Integrity Learner', 'email': email,
                          'password': password, 'password_confirmation': password})
        if registered[0] != 201:
            raise AssertionError('Integrity fixture registration')
        return call('POST', '/auth/login', {'email': email, 'password': password})[1]['data']['access_token']

    token, other = account('integrity-owner'), account('integrity-other')
    now = datetime.now(timezone.utc)
    exam = call('POST', '/admin/exams', {'title': 'Integrity signals fixture',
                'starts_at': (now - timedelta(hours=1)).isoformat(),
                'ends_at': (now + timedelta(hours=2)).isoformat(), 'attempt_limit': 5}, admin_token)[1]['data']['exam']['id']
    call('POST', '/admin/questions', {'exam_id': exam, 'subject': 'Banking', 'difficulty': 'easy',
         'prompt': 'Which bank account is a deposit?', 'options': [
             {'text': text, 'is_correct': index == 0} for index, text in enumerate(
                 ['Savings account', 'Loan payable', 'Overdraft liability', 'Credit card balance'])]}, admin_token)
    check(call('PUT', f'/admin/exams/{exam}', {'status': 'published'}, admin_token)[0] == 200,
          'integrity fixture examination is publishable')

    def start():
        nonlocal token
        data = call('POST', f'/exams/{exam}/start', {}, token)[1]['data']
        token = data['session']['access_token']
        return data['attempt']['id']

    attempt = start()
    path = f'/attempts/{attempt}/events'
    summary = f'/attempts/{attempt}/integrity'
    def event(kind='tab_hidden'):
        return {'client_event_id': str(uuid.uuid4()), 'event_type': kind}
    def send(rows, actor=None):
        return call('POST', path, {'events': rows}, actor or token)

    check(call('GET', summary)[0] == 401 and call('POST', path, {'events': [event()]})[0] == 401,
          'event and summary endpoints require a bearer token')
    check(call('GET', summary, token=other)[0] == 404 and send([event()], other)[0] == 404,
          'another Student cannot read or append attempt events')
    check(call('GET', summary, token=admin_token)[0] == 403,
          'Admin cannot use Student event endpoints')
    check(call('GET', summary, token=token)[1]['data']['warning_count'] == 0, 'new attempt has zero recorded warnings')
    rows = [event(kind) for kind in ['tab_hidden', 'fullscreen_exit', 'copy_blocked', 'paste_blocked', 'context_menu_blocked']]
    status, response, _ = send(rows)
    check(status == 200 and response['data']['total_events'] == 5 and response['data']['warning_count'] == 2,
          'server distinguishes focus warnings from blocked interaction counts')
    check(send(rows)[1]['data']['total_events'] == 5, 'lost-response replay does not duplicate event counts')
    check(send([rows[0] | {'event_type': 'copy_blocked'}])[0] == 409,
          'same event ID cannot change its event type')
    before = sql(f'SELECT COUNT(*) FROM attempt_events WHERE attempt_id={attempt};')
    check(send([event(), rows[0] | {'event_type': 'copy_blocked'}])[0] == 409
          and sql(f'SELECT COUNT(*) FROM attempt_events WHERE attempt_id={attempt};') == before,
          'conflicting batch inserts nothing atomically')
    for payload in [[], [event()] * 2, [event() for _ in range(26)], [event('unknown')],
                    [event() | {'client_event_id': 'not-a-uuid'}], [event() | {'occurred_at': now.isoformat()}]]:
        check(send(payload)[0] == 422, 'malformed, duplicate, oversized, or untrusted event fields rejected')
    check(call('GET', summary + '?student_id=1', token=token)[0] == 422, 'integrity summary rejects unknown query parameters')
    check(call('GET', f'/attempts/999999999/integrity', token=token)[0] == 404, 'missing event attempt is private 404')
    check(sql(f"SELECT COUNT(*) FROM attempt_events WHERE attempt_id={attempt} AND occurred_at BETWEEN DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 MINUTE) AND UTC_TIMESTAMP(6);") == '5',
          'event timestamps use server receipt time')
    call('POST', f'/attempts/{attempt}/submit', {}, token)
    check(send(rows)[0] == 200, 'identical event replay remains idempotent after submission')
    check(send([event()])[0] == 409, 'new events cannot be invented after finalization')
    reviewed = call('GET', f'/admin/results/{attempt}', token=admin_token)[1]['data']
    check(sum(item['count'] for item in reviewed['integrity_events']) == 5 and reviewed['score'] == '0.00',
          'Admin review exposes counts without modifying server grading')
    expired = start()
    sql(f"UPDATE attempts SET started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR), deadline_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id={expired};")
    check(call('POST', f'/attempts/{expired}/events', {'events': [event()]}, token)[0] == 409
          and sql(f'SELECT status FROM attempts WHERE id={expired};') == 'expired',
          'late event rejection still commits lazy expiry')
    capped = start()
    values = ','.join(f"({capped},'{uuid.uuid4()}','copy_blocked')" for _ in range(2000))
    sql('INSERT INTO attempt_events (attempt_id,client_event_id,event_type) VALUES ' + values + ';')
    check(call('POST', f'/attempts/{capped}/events', {'events': [event()]}, token)[0] == 409,
          'per-attempt event storage is capped at 2000 rows')
    for _ in range(60):
        status = call('POST', f'/attempts/{capped}/events', {'events': [event()]}, token)[0]
        if status == 429:
            break
    check(status == 429, 'event endpoint enforces its per-Student request rate')
