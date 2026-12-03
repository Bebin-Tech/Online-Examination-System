"""Run the real Student UI against an isolated MySQL/PHP/Vite stack.

Requires Python 3.10+, PHP 8.2, MySQL 8, frontend npm ci, and Chrome or Edge.
Test database/storage settings override .env through the child process environment.
No application .env or existing database is modified; generated credentials are used.
"""
import argparse
import json
import os
from pathlib import Path
import secrets
import shutil
import socket
import subprocess
import sys
import time
import uuid
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend/tests'))
from run_auth_smoke import available_port, wait_for_port


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--php', default=shutil.which('php') or str(ROOT / '.local/tools/php82/php.exe'))
    parser.add_argument('--mysqld', default=shutil.which('mysqld') or r'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe')
    parser.add_argument('--mysql', default=shutil.which('mysql') or r'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe')
    parser.add_argument('--browser', choices=['chrome', 'msedge', 'chromium'], default='chrome')
    parser.add_argument('--suite', choices=['student', 'admin', 'integrity', 'all'], default='student')
    parser.add_argument('--with-collection', action='store_true', help='Also replay the trusted Postman collection using Node built-ins')
    parser.add_argument('--hold', action='store_true', help='Keep preview alive after tests until its stop file exists')
    args = parser.parse_args()
    runtime = ROOT / '.local' / ('student-ui-' + uuid.uuid4().hex[:12])
    data = runtime / 'mysql-data'
    data.mkdir(parents=True)
    db_port, api_port = available_port(), available_port()
    while api_port == db_port:
        api_port = available_port()
    web_port = 5173
    # Refuse an occupied preview port before starting any fixture process.
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', web_port))
    processes, logs = [], []
    env = os.environ.copy() | {
        'APP_ENV': 'testing', 'API_BASE_PATH': '/api/v1', 'JWT_SECRET': secrets.token_hex(32),
        'JWT_TTL_SECONDS': '7200', 'RESET_DELIVERY': 'auto',
        'DB_HOST': '127.0.0.1', 'DB_PORT': str(db_port), 'DB_DATABASE': 'student_ui_smoke',
        'DB_USERNAME': 'root', 'DB_PASSWORD': '', 'STORAGE_PATH': str(runtime / 'storage'),
        'MAIL_TRANSPORT': 'file', 'FRONTEND_URL': f'http://127.0.0.1:{web_port}',
        'CORS_ORIGINS': f'http://127.0.0.1:{web_port},http://localhost:{web_port}',
        'API_PROXY_TARGET': f'http://127.0.0.1:{api_port}', 'VITE_API_BASE_URL': '/api/v1',
        'REGISTRATION_ENABLED': 'true', 'API_IP_LIMIT': '100000', 'AUTH_IP_LIMIT': '10000',
        'LOGIN_IP_LIMIT': '1000', 'REGISTER_IP_LIMIT': '1000',
        'UI_BASE_URL': f'http://127.0.0.1:{web_port}', 'UI_ARTIFACT_DIR': str(runtime),
        'UI_BROWSER': args.browser, 'UI_PASSWORD': secrets.token_hex(16),
        'UI_ADMIN_EMAIL': 'admin-ui@example.test', 'UI_ADMIN_PASSWORD': secrets.token_hex(16),
    }
    cli = [args.mysql, '--no-defaults', '--protocol=TCP', '--host=127.0.0.1', f'--port={db_port}', '--user=root', '--batch', '--skip-column-names', '--default-character-set=utf8mb4']
    env['UI_MYSQL_COMMAND'] = json.dumps(cli + ['--database=student_ui_smoke'])

    def sql(statement, database=True):
        result = subprocess.run(cli + (['--database=student_ui_smoke'] if database else []), input="SET SESSION time_zone='+00:00';\n" + statement, capture_output=True, encoding='utf-8', timeout=30)
        if result.returncode:
            (runtime / 'sql-error.log').write_text(result.stderr, encoding='utf-8')
            raise RuntimeError('UI test database setup failed; inspect ignored diagnostics.')
        return result.stdout.strip()

    def launch(command, cwd, label):
        log = (runtime / (label + '.log')).open('w', encoding='utf-8')
        logs.append(log)
        process = subprocess.Popen(command, cwd=cwd, env=env, stdout=log, stderr=log)
        processes.append(process)
        return process

    try:
        base = str(Path(args.mysqld).resolve().parent.parent)
        init = subprocess.run([args.mysqld, '--no-defaults', '--initialize-insecure', f'--basedir={base}', f'--datadir={data}'], capture_output=True, timeout=45)
        if init.returncode:
            (runtime / 'mysql-init.log').write_bytes(init.stderr)
            raise RuntimeError('Isolated MySQL initialization failed.')
        mysql = launch([args.mysqld, '--no-defaults', f'--basedir={base}', f'--datadir={data}', '--bind-address=127.0.0.1', f'--port={db_port}', '--mysqlx=0', '--skip-log-bin', '--innodb-buffer-pool-size=64M', '--console'], ROOT, 'mysql')
        wait_for_port(mysql, db_port)
        sql('CREATE DATABASE student_ui_smoke CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;', False)
        sql((ROOT / 'database/database.sql').read_text(encoding='utf-8'))
        # Test-only rolling schedules. The seed itself is never changed.
        sql("UPDATE exams SET starts_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR), ends_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 2 HOUR), attempt_limit=5, shuffle_questions=0, shuffle_options=0;")
        if args.suite in ['admin', 'integrity', 'all'] or args.with_collection:
            created = subprocess.run([args.php, 'bin/create-admin.php'], cwd=ROOT / 'backend', env=env | {'ADMIN_EMAIL': env['UI_ADMIN_EMAIL'], 'ADMIN_PASSWORD': env['UI_ADMIN_PASSWORD'], 'ADMIN_NAME': 'Campus Administrator'}, capture_output=True, text=True, timeout=20)
            if created.returncode:
                raise RuntimeError('Could not create the isolated Admin fixture.')
        php = launch([args.php, '-S', f'127.0.0.1:{api_port}', '-t', 'public', 'public/index.php'], ROOT / 'backend', 'php')
        wait_for_port(php, api_port)
        vite = launch([shutil.which('node') or 'node', 'node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', str(web_port)], ROOT / 'frontend', 'vite')
        wait_for_port(vite, web_port)
        with urllib.request.urlopen(env['UI_BASE_URL'], timeout=15) as response:
            if response.status != 200:
                raise RuntimeError('Frontend readiness check failed.')
        print('Preview ready: ' + env['UI_BASE_URL'], flush=True)
        suites = ['student', 'admin', 'integrity'] if args.suite == 'all' else [args.suite]
        for suite in suites:
            script = {'student': 'tests/browser-smoke.mjs', 'admin': 'tests/admin-browser-smoke.mjs', 'integrity': 'tests/integrity-browser-smoke.mjs'}[suite]
            result = subprocess.run([shutil.which('node') or 'node', script], cwd=ROOT / 'frontend', env=env, timeout=300)
            if result.returncode:
                raise RuntimeError('Browser checks failed; inspect screenshots and logs in ' + str(runtime))
        if args.with_collection:
            collection_env = env | {
                'COLLECTION_BASE_URL': f'http://127.0.0.1:{api_port}/api/v1',
                'COLLECTION_ALLOW_MUTATIONS': 'true', 'COLLECTION_REQUIRE_MUTATIONS': 'true',
                'COLLECTION_ADMIN_EMAIL': env['UI_ADMIN_EMAIL'], 'COLLECTION_ADMIN_PASSWORD': env['UI_ADMIN_PASSWORD'],
                'COLLECTION_INCLUDE_CSV_COMMIT': 'true',
            }
            executed = subprocess.run([shutil.which('node') or 'node', 'run_collection.mjs'], cwd=ROOT / 'testing', env=collection_env, timeout=180)
            if executed.returncode:
                raise RuntimeError('Postman collection execution failed.')
        # Assert persistence and grading in the real database, beyond visible browser content.
        persisted = sql("SELECT COUNT(*) FROM attempts WHERE status IN ('submitted','expired');")
        if int(persisted) < (1 if args.suite == 'integrity' else 2):
            raise AssertionError('Both manual and timed submissions must be finalized in the database.')
        print('PASS: real database contains completed submission fixtures.', flush=True)
        if args.suite in ['integrity', 'all']:
            if int(sql('SELECT COUNT(*) FROM attempt_events;')) < 7:
                raise AssertionError('Browser activity events must be confirmed in MySQL.')
            print('PASS: browser activity events persisted in MySQL.', flush=True)
        if args.suite in ['admin', 'all']:
            audited = sql("SELECT COUNT(DISTINCT action) FROM audit_logs WHERE action IN ('exam.created','exam.updated','exam.archived','question.created','question.updated','question.deleted','questions.csv_imported','student.deactivated','student.activated','results.exported');")
            if int(audited) != 10:
                raise AssertionError('All ten Admin mutation/export audit types must be present.')
            print('PASS: all ten Admin mutation/export audit types persisted in MySQL.', flush=True)
        print('Browser diagnostics: ' + str(runtime), flush=True)
        if args.hold:
            print('Retained preview. Stop by creating: ' + str(runtime / 'stop'), flush=True)
            while not (runtime / 'stop').exists():
                if any(process.poll() is not None for process in processes):
                    raise RuntimeError('A preview process exited early.')
                time.sleep(0.25)
    finally:
        # Reverse launch order: Vite, PHP, and finally the exact isolated MySQL process.
        for process in reversed(processes[1:]):
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=15)
        if processes and processes[0].poll() is None:
            admin = str(Path(args.mysql).with_name('mysqladmin.exe' if os.name == 'nt' else 'mysqladmin'))
            stopped = subprocess.run([admin, '--no-defaults', '--protocol=TCP', '--host=127.0.0.1', f'--port={db_port}', '--user=root', 'shutdown'], capture_output=True, timeout=15)
            if stopped.returncode:
                processes[0].terminate()
            processes[0].wait(timeout=15)
        for log in logs:
            log.close()


if __name__ == '__main__':
    main()
