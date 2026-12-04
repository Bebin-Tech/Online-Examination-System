"""Verify the Railway image with an isolated MySQL 8 container and owned volumes.

No existing database, container, credentials or published application is changed.
Generated credentials stay in process environment and are never command arguments.
"""
import json
import os
from pathlib import Path
import secrets
import socket
import subprocess
import time
import urllib.error
import urllib.request
import uuid

ROOT = Path(__file__).resolve().parents[2]


def main():
    tag = 'commerce-qa-' + uuid.uuid4().hex[:12]
    network, mysql, api, volume = tag + '-net', tag + '-mysql', tag + '-api', tag + '-storage'
    created = []
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    env = os.environ.copy() | {
        'MYSQL_ROOT_PASSWORD': secrets.token_hex(24), 'MYSQL_DATABASE': 'commerce_qa',
        'MYSQL_USER': 'exam_app', 'MYSQL_PASSWORD': secrets.token_hex(24),
        'APP_ENV': 'production', 'JWT_SECRET': secrets.token_hex(32),
        'DB_HOST': mysql, 'DB_PORT': '3306', 'DB_DATABASE': 'commerce_qa', 'DB_USERNAME': 'exam_app',
        'MAIL_TRANSPORT': 'manual', 'RESET_DELIVERY': 'queued',
        'FRONTEND_URL': 'https://commerce-qa.vercel.app', 'CORS_ORIGINS': 'https://commerce-qa.vercel.app',
        'REGISTRATION_ENABLED': 'true', 'RAILWAY_EDGE_TRUST': '1',
        'RAILWAY_ENVIRONMENT_ID': str(uuid.uuid4()), 'PUBLIC_API_ORIGIN': 'https://commerce-qa.up.railway.app',
        'RAILWAY_VOLUME_MOUNT_PATH': '/data', 'ADMIN_EMAIL': 'admin@example.test',
        'ADMIN_NAME': 'QA Administrator', 'ADMIN_PASSWORD': secrets.token_hex(16),
    }
    env['DB_PASSWORD'] = env['MYSQL_PASSWORD']
    env['MYSQL_PWD'] = env['MYSQL_ROOT_PASSWORD']

    def docker(*args, ok=True, input_text=None):
        result = subprocess.run(['docker', *args], env=env, text=True, capture_output=True,
            input=input_text, timeout=180)
        if ok and result.returncode:
            # Docker output can include settings; keep it out of the chat/console.
            raise RuntimeError('Owned Docker fixture operation failed: ' + args[0])
        return result

    def wait(check, seconds=80):
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            if check():
                return
            time.sleep(1)
        raise RuntimeError('Owned container fixture did not become ready.')

    checks = 0

    def check(value, label):
        nonlocal checks
        if not value:
            raise AssertionError(label)
        checks += 1

    def request(path, method='GET', payload=None, headers=None, edge=True):
        actual_headers = {'Accept': 'application/json', 'Content-Type': 'application/json'}
        if edge:
            actual_headers |= {'X-Forwarded-Proto': 'https', 'X-Forwarded-Host': 'commerce-qa.up.railway.app',
                'X-Real-IP': '203.0.113.8', 'Origin': env['FRONTEND_URL']}
        actual_headers |= headers or {}
        req = urllib.request.Request(f'http://127.0.0.1:{port}' + path, method=method,
            data=json.dumps(payload).encode() if payload is not None else None, headers=actual_headers)
        try:
            response = urllib.request.urlopen(req, timeout=10)
        except urllib.error.HTTPError as error:
            response = error
        body = response.read()
        return response.code, response.headers, json.loads(body) if body.startswith(b'{') else body

    try:
        docker('network', 'create', network)
        created.append(('network', network))
        docker('volume', 'create', volume)
        created.append(('volume', volume))
        docker('run', '-d', '--name', mysql, '--network', network,
            '-e', 'MYSQL_ROOT_PASSWORD', '-e', 'MYSQL_DATABASE', '-e', 'MYSQL_USER', '-e', 'MYSQL_PASSWORD', 'mysql:8.0.46')
        created.append(('container', mysql))
        wait(lambda: docker('exec', '-e', 'MYSQL_PWD', mysql, 'mysql', '-uroot', '-Nse', 'SELECT 1', ok=False).returncode == 0)
        keys = ['APP_ENV', 'JWT_SECRET', 'DB_HOST', 'DB_PORT', 'DB_DATABASE', 'DB_USERNAME', 'DB_PASSWORD',
            'MAIL_TRANSPORT', 'RESET_DELIVERY', 'FRONTEND_URL', 'CORS_ORIGINS', 'REGISTRATION_ENABLED',
            'RAILWAY_EDGE_TRUST', 'RAILWAY_ENVIRONMENT_ID', 'PUBLIC_API_ORIGIN', 'RAILWAY_VOLUME_MOUNT_PATH']
        flags = [part for key in keys for part in ['-e', key]]
        docker('run', '-d', '--name', api, '--network', network, '-p', f'127.0.0.1:{port}:8080',
            '-v', volume + ':/data', *flags, 'commerce-api:railway-review')
        created.append(('container', api))

        def listening():
            try:
                return request('/api/v1/health')[0] == 200
            except (OSError, ValueError):
                return False

        wait(listening, 30)
        installed = docker('exec', api, 'php', '/srv/commerce/backend/bin/install-schema.php', '--confirm-empty-database')
        check(installed.returncode == 0, 'Initial schema import')
        check(docker('exec', api, 'php', '/srv/commerce/backend/bin/install-schema.php', '--confirm-empty-database', ok=False).returncode == 1, 'Second schema import refused')
        # Import only the generated demo content into this freshly owned fixture.
        # Never run this seed or the restore below against a configured/live database.
        seed = (ROOT / 'database/database.sql').read_text(encoding='utf-8')
        seed = seed[seed.index('SET @seed_anchor ='):]
        docker('exec', '-i', '-e', 'MYSQL_PWD', mysql, 'mysql', '-uroot', 'commerce_qa', input_text=seed)
        docker('exec', '-e', 'ADMIN_EMAIL', '-e', 'ADMIN_NAME', '-e', 'ADMIN_PASSWORD', api,
            'php', '/srv/commerce/backend/bin/create-admin.php')
        status, headers, _ = request('/api/v1/health')
        check(status == 200, 'Apache/PHP/MySQL readiness')
        check(headers.get('Strict-Transport-Security') == 'max-age=31536000', 'HSTS behind Railway adapter')
        check(request('/api/v1/auth/me', edge=False)[0] == 403, 'Untrusted ingress refused')
        check(request('/api/v1/auth/me', headers={'X-Forwarded-Proto': 'http'})[0] == 403, 'HTTP forwarding refused')
        check(request('/api/v1/auth/me', headers={'X-Forwarded-Host': 'attacker.test'})[0] == 403, 'Wrong forwarded host refused')
        check(request('/api/v1/auth/me')[0] == 401, 'Anonymous API denied')
        for path in ['/.env', '/backend/bootstrap.php', '/database/schema.sql', '/anything.php']:
            check(request(path)[0] == 404, 'Private/source path refused')
        password = secrets.token_hex(16)
        status, _, registered = request('/api/v1/auth/register', 'POST', {
            'name': 'Container Student', 'email': 'container@example.test',
            'password': password, 'password_confirmation': password})
        check(status == 201 and registered['success'], 'Real Student registration')
        status, _, logged = request('/api/v1/auth/login', 'POST', {'email': 'container@example.test', 'password': password})
        check(status == 200 and logged['success'], 'Real Student login')
        token = logged['data']['access_token']
        status, _, started = request('/api/v1/exams/1/start', 'POST', {},
            headers={'Authorization': 'Bearer ' + token})
        check(status == 201, 'Scheduled seeded exam starts')
        attempt = started['data']['attempt']
        token = started['data']['session']['access_token']
        auth = {'Authorization': 'Bearer ' + token}
        check(all('correct_option_id' not in q and 'explanation' not in q
            and all('is_correct' not in o for o in q['options']) for q in attempt['questions']),
            'Active snapshot withholds grading keys')
        answers = [{'question_id': q['id'], 'selected_option_id': q['options'][0]['id'],
            'marked_for_review': index == 0} for index, q in enumerate(attempt['questions'])]
        path = '/api/v1/attempts/' + str(attempt['id'])
        check(request(path + '/answer', 'PUT', {'revision': 1, 'answers': answers}, auth)[0] == 200,
            'Real exam answer batch saves')
        status, _, resumed = request(path, headers=auth)
        saved = resumed['data']['attempt']
        check(status == 200 and saved['deadline_at'] == attempt['deadline_at']
            and [q['id'] for q in saved['questions']] == [q['id'] for q in attempt['questions']]
            and all(q['selected_option_id'] == a['selected_option_id']
                and q['marked_for_review'] == a['marked_for_review']
                for q, a in zip(saved['questions'], answers)), 'Resume preserves deadline, order and saved answers')
        status, _, submitted = request(path + '/submit', 'POST', {}, auth)
        check(status == 200 and submitted['data']['status'] == 'submitted', 'Server grades saved answers')
        status, _, repeated = request(path + '/submit', 'POST', {}, auth)
        check(status == 200 and all(submitted['data'][key] == repeated['data'][key]
            for key in ['score', 'raw_score', 'submitted_at', 'review']), 'Double submit preserves terminal grade')
        check(request(path + '/answer', 'PUT', {'revision': 2, 'answers': answers}, auth)[0] == 409,
            'Terminal answer changes refused')
        status, _, active = request('/api/v1/exams/1/start', 'POST', {}, auth)
        check(status == 201 and active['data']['attempt']['id'] != attempt['id'],
            'Second permitted attempt stays active for restore rehearsal')
        status, _, recovery = request('/api/v1/auth/forgot-password', 'POST', {'email': 'container@example.test'})
        check(status == 202 and recovery['data']['delivery'] == 'administrator', 'Current-plan operator recovery instructions')
        status, _, absent = request('/api/v1/auth/forgot-password', 'POST', {'email': 'absent@example.test'})
        check(status == 202 and absent == recovery, 'Operator recovery does not enumerate accounts')
        env['RECOVERY_EMAIL'] = 'container@example.test'
        env['RECOVERY_REASON'] = 'QA identity verified in isolated fixture'
        issued = docker('exec', '-e', 'RECOVERY_EMAIL', '-e', 'RECOVERY_REASON', api, 'php',
            '/srv/commerce/backend/bin/issue-reset-link.php', '--identity-verified')
        import re
        reset = re.search(r'#token=([a-f0-9]{64})', issued.stdout).group(1)
        check(bool(reset), 'Private CLI issues a single-use recovery link')
        # Keep the original session until after other checks; reset is exercised at the end.
        check(request('/api/v1/auth/me', headers={'Authorization': 'Bearer ' + token})[0] == 200, 'Bearer survives Apache rewrite')
        check(request('/api/v1/admin/stats', headers={'Authorization': 'Bearer ' + token})[0] == 403, 'Role boundary')
        status, _, logged = request('/api/v1/auth/login', 'POST', {'email': env['ADMIN_EMAIL'], 'password': env['ADMIN_PASSWORD']})
        check(status == 200, 'CLI Admin login')
        check(request('/api/v1/admin/stats', headers={'Authorization': 'Bearer ' + logged['data']['access_token']})[0] == 200, 'Real Admin statistics')
        status, headers, report = request('/api/v1/admin/results/export?format=pdf',
            headers={'Authorization': 'Bearer ' + logged['data']['access_token']})
        check(status == 200 and isinstance(report, bytes) and report.startswith(b'%PDF-'), 'Linux PDF export includes private template and fonts')
        check(request('/api/v1/auth/me', headers={'Origin': 'https://attacker.test'})[0] == 403, 'Unapproved origin blocked')
        status, headers, _ = request('/api/v1/auth/me', 'OPTIONS', headers={
            'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'Authorization,Content-Type'})
        check(status == 204 and headers.get('Access-Control-Allow-Origin') == env['FRONTEND_URL'], 'Exact CORS preflight')
        check(docker('exec', '--user', 'www-data', api, 'php', '/srv/commerce/backend/bin/finalize-expired-attempts.php').returncode == 0, 'Unprivileged expiry worker')
        check(docker('exec', '--user', 'www-data', api, 'php', '/srv/commerce/backend/bin/dispatch-reset-mail.php').returncode == 0, 'Unprivileged empty-mail worker')
        docker('exec', '--user', 'www-data', api, 'php', '-r', "file_put_contents('/data/restart-proof', 'private-volume');")
        docker('restart', api)
        wait(listening, 30)
        check(request('/api/v1/auth/me', headers={'Authorization': 'Bearer ' + token})[0] == 200, 'Session/database survive container restart')
        check(docker('exec', '--user', 'www-data', api, 'php', '-r', "echo file_get_contents('/data/restart-proof');").stdout == 'private-volume', 'Private volume survives container restart')
        changed = secrets.token_hex(16)
        recovery_body = {'token': reset, 'password': changed, 'password_confirmation': changed}
        check(request('/api/v1/auth/reset-password', 'POST', recovery_body)[0] == 200, 'Operator link resets the password')
        check(request('/api/v1/auth/reset-password', 'POST', recovery_body)[0] == 422, 'Operator link cannot be reused')
        check(request('/api/v1/auth/me', headers={'Authorization': 'Bearer ' + token})[0] == 401, 'Recovery revokes old sessions')

        # Keep SQL/password hashes in process memory only. Restore into a separate,
        # fresh database in the owned container; production is never a restore target.
        dump_flags = ['--single-transaction', '--no-tablespaces', '--set-gtid-purged=OFF',
            '--hex-blob', '--order-by-primary', '--skip-comments', '--skip-dump-date']
        def dump(database, data_only=False):
            flags = dump_flags + (['--no-create-info', '--skip-extended-insert'] if data_only else [])
            return docker('exec', '-e', 'MYSQL_PWD', mysql, 'mysqldump', '-uroot',
                *flags, database).stdout

        backup = dump('commerce_qa')
        source_data = dump('commerce_qa', True)
        check(bool(backup) and 'CREATE TABLE' in backup, 'Consistent full SQL backup created in memory')
        docker('exec', '-e', 'MYSQL_PWD', mysql, 'mysql', '-uroot', '-e',
            'CREATE DATABASE commerce_restore CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci')
        docker('exec', '-i', '-e', 'MYSQL_PWD', mysql, 'mysql', '-uroot', 'commerce_restore',
            input_text=backup)
        check(dump('commerce_restore', True) == source_data,
            'Restored rows exactly match users, snapshots, answers, tokens and audit records')
        def restore_query(sql):
            return docker('exec', '-e', 'MYSQL_PWD', mysql, 'mysql', '-uroot', '-Nse',
                sql, 'commerce_restore').stdout.strip()

        check(restore_query('SELECT COUNT(*) FROM information_schema.tables '
            "WHERE table_schema='commerce_restore'") == '10', 'Restore contains all ten tables')
        check(restore_query("SELECT COUNT(*) FROM attempts WHERE status='submitted'") == '1'
            and restore_query("SELECT COUNT(*) FROM attempts WHERE status='in_progress'") == '1',
            'Restore preserves finalized and active attempts')
        check(restore_query('SELECT COUNT(*) FROM attempt_answers') == '24'
            and restore_query('SELECT COUNT(*) FROM attempt_answers WHERE selected_option_id IS NOT NULL') == '12',
            'Restore preserves committed answers and unanswered active-attempt rows')
        check(docker('exec', '-e', 'MYSQL_PWD', mysql, 'mysql', '-uroot', 'commerce_restore',
            '-e', 'DELETE FROM exams WHERE id=1', ok=False).returncode != 0,
            'Restored foreign keys still protect attempted exams')
        check(dump('commerce_qa', True) == source_data, 'Restore rehearsal leaves source data unchanged')
        print(json.dumps({'success': True, 'checks': checks, 'image': 'commerce-api:railway-review',
            'database': 'isolated MySQL 8.0.46', 'backup_restore': 'separate owned database; in-memory SQL only',
            'external_smtp': 'not exercised', 'cleanup': 'owned fixtures removed in finally'}, indent=2))
    finally:
        for kind, name in reversed(created):
            if kind == 'container':
                docker('rm', '-f', '-v', name, ok=False)
            else:
                docker(kind, 'rm', name, ok=False)


if __name__ == '__main__':
    main()
