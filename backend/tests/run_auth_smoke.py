"""Exercise the real PHP HTTP API against a fresh, isolated MySQL instance.

Python 3.10+, standard library only. Requires installed Composer dependencies,
PHP 8.2 with pdo_mysql, and MySQL 8 binaries. No existing database is touched.
Runs two loopback-only processes, retains ignored diagnostics under .local/,
then shuts both processes down. No passwords/tokens are printed.
"""

import argparse
import email
import email.policy
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import time
import urllib.error
import urllib.request
import uuid


ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"


def available_port() -> int:
    with socket.socket() as connection:
        connection.bind(("127.0.0.1", 0))
        return connection.getsockname()[1]


def wait_for_port(process: subprocess.Popen, port: int) -> None:
    deadline = time.monotonic() + 25
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError("Test server exited early; inspect the ignored .local test diagnostics.")
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError("Test server did not become ready within 25 seconds.")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--php", default=shutil.which("php") or str(ROOT / ".local/tools/php82/php.exe"))
    parser.add_argument("--mysqld", default=shutil.which("mysqld") or r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe")
    parser.add_argument("--mysql", default=shutil.which("mysql") or r"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe")
    parser.add_argument("--with-student", action="store_true", help="Also run student attempt and concurrency checks")
    parser.add_argument("--with-admin", action="store_true", help="Run all auth, Student, and Admin scenarios")
    parser.add_argument("--with-security", action="store_true", help="Run all phases including security scenarios")
    parser.add_argument("--with-integrity", action="store_true", help="Also run examination activity event checks")
    args = parser.parse_args()
    if not (BACKEND / "vendor/autoload.php").exists():
        raise SystemExit("Run composer install in backend/ before the integration smoke test.")
    runtime = ROOT / ".local" / ("auth-smoke-" + uuid.uuid4().hex[:12])
    data = runtime / "mysql-data"
    data.mkdir(parents=True)
    mysql_port, http_port = available_port(), available_port()
    while http_port == mysql_port:
        http_port = available_port()
    mysql_process = None
    php_process = None
    mysql_log = (runtime / "mysql-console.log").open("w", encoding="utf-8")
    php_log = (runtime / "php-server.log").open("w", encoding="utf-8")
    outbox = runtime / "storage/mail"
    outbox.mkdir(parents=True, exist_ok=True)
    original_mail = set(outbox.glob("*.eml"))
    test_mail = set()
    secret = secrets.token_hex(32)
    environment = os.environ.copy()
    environment.update({
        "APP_ENV": "testing", "API_BASE_PATH": "/api/v1", "JWT_SECRET": secret,
        "JWT_ISSUER": "commerce-examination-api", "JWT_AUDIENCE": "commerce-examination-web",
        "JWT_TTL_SECONDS": "7200", "DB_HOST": "127.0.0.1", "DB_PORT": str(mysql_port),
        "DB_DATABASE": "exam_auth_smoke", "DB_USERNAME": "root", "DB_PASSWORD": "",
        "MAIL_TRANSPORT": "file", "MAIL_FROM_ADDRESS": "no-reply@example.test",
        "FRONTEND_URL": "http://localhost:5173", "CORS_ORIGINS": "http://localhost:5173,http://127.0.0.1:5173",
        "REGISTRATION_ENABLED": "true", "LOGIN_ACCOUNT_LIMIT": "5", "LOGIN_IP_LIMIT": "100",
        "LOGIN_WINDOW_SECONDS": "900", "LOGIN_LOCKOUT_SECONDS": "900", "REGISTER_IP_LIMIT": "20",
        "RESET_IP_LIMIT": "20", "RESET_ACCOUNT_LIMIT": "10", "RESET_TTL_SECONDS": "1800",
        "JSON_MAX_BYTES": "65536",
        "API_IP_LIMIT": "100000", "AUTH_IP_LIMIT": "10000", "TRUSTED_PROXIES": "", "RESET_DELIVERY": "auto",
        "STORAGE_PATH": str(runtime / "storage"),
    })
    cli = [args.mysql, "--no-defaults", "--protocol=TCP", "--host=127.0.0.1", f"--port={mysql_port}",
           "--user=root", "--batch", "--skip-column-names", "--default-character-set=utf8mb4"]
    count = 0

    def check(condition: bool, label: str) -> None:
        nonlocal count
        if not condition:
            raise AssertionError(label)
        count += 1
        print(f"PASS {count:02d}: {label}", flush=True)

    def sql(statement: str, database: bool = True) -> str:
        # File-backed stdin/stdout avoid intermittent Windows mysql pipe truncation.
        output = runtime / "query-output.txt"
        source = runtime / "query-input.sql"
        source.write_text("SET SESSION time_zone = '+00:00';\n" + statement + "\n", encoding="utf-8")
        with source.open("rb") as source_stream, output.open("wb") as stream:
            result = subprocess.run(cli + (["--database=exam_auth_smoke"] if database else []),
                                    stdin=source_stream, stdout=stream, stderr=subprocess.PIPE,
                                    encoding="utf-8", timeout=30)
        if result.returncode != 0:
            # Test statements never contain credentials; still keep full diagnostics private.
            (runtime / "sql-error.log").write_text(result.stderr, encoding="utf-8")
            raise RuntimeError("Test database operation failed; inspect .local diagnostics.")
        return output.read_text(encoding="utf-8").strip()

    def call(method: str, path: str, body=None, token=None, headers=None, raw=None, download=False, absolute=False):
        request_headers = {"Accept": "application/json"}
        if body is not None:
            request_headers["Content-Type"] = "application/json"
        if token:
            request_headers["Authorization"] = "Bearer " + token
        request_headers.update(headers or {})
        payload = raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
        prefix = "" if absolute else "/api/v1"
        request = urllib.request.Request(f"http://127.0.0.1:{http_port}" + prefix + path, payload, request_headers, method=method)
        try:
            response = urllib.request.urlopen(request, timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            content = response.read()
            status = response.status
            response_headers = response.headers
        if status == 204:
            return status, None, response_headers
        if download and status == 200:
            return status, content, response_headers
        result = json.loads(content)
        if set(result) != {"success", "data", "message", "errors"} or result["success"] != (status < 400):
            raise AssertionError("Standard response envelope")
        if not re.fullmatch(r"[a-f0-9]{32}", response_headers.get("X-Request-ID", "")):
            raise AssertionError("Server-generated request ID")
        return status, result, response_headers

    def reset_token() -> str:
        nonlocal test_mail
        new_files = set(outbox.glob("*.eml")) - original_mail - test_mail
        if len(new_files) != 1:
            raise AssertionError("One reset email must be written for the active known account")
        test_mail |= new_files
        message = email.message_from_bytes(next(iter(new_files)).read_bytes(), policy=email.policy.default)
        body = message.get_content()
        match = re.search(r"/reset-password#token=([a-f0-9]{64})", body)
        if match is None:
            raise AssertionError("Reset link fragment format")
        return match.group(1)

    try:
        base = str(Path(args.mysqld).resolve().parent.parent)
        initialize = subprocess.run([args.mysqld, "--no-defaults", "--initialize-insecure", f"--basedir={base}",
                                     f"--datadir={data}"], stdout=mysql_log, stderr=mysql_log, timeout=45)
        if initialize.returncode != 0:
            raise RuntimeError("Isolated MySQL initialization failed; inspect .local diagnostics.")
        mysql_process = subprocess.Popen([args.mysqld, "--no-defaults", f"--basedir={base}", f"--datadir={data}",
            "--bind-address=127.0.0.1", f"--port={mysql_port}", "--mysqlx=0", "--skip-log-bin",
            "--innodb-buffer-pool-size=64M", "--console"], stdout=mysql_log, stderr=mysql_log)
        wait_for_port(mysql_process, mysql_port)
        sql("CREATE DATABASE exam_auth_smoke CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;", False)
        sql((ROOT / "database/database.sql").read_text(encoding="utf-8"))
        # Exercise the upgrade path from the previous release, then deployment replay.
        sql("ALTER TABLE users DROP CHECK chk_users_leaderboard, DROP COLUMN leaderboard_opt_in;")
        for _ in range(2):
            migration = subprocess.run([args.php, "bin/migrate.php"], cwd=BACKEND, env=environment,
                                       capture_output=True, text=True, timeout=25)
            check(migration.returncode == 0, "additive privacy migration and replay succeed")
        check(sql("SELECT COLUMN_DEFAULT FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='leaderboard_opt_in';") == "0", "upgrade defaults existing accounts to private")
        php_process = subprocess.Popen([args.php, "-S", f"127.0.0.1:{http_port}", "-t", "public", "public/index.php"],
                                       cwd=BACKEND, env=environment, stdout=php_log, stderr=php_log)
        wait_for_port(php_process, http_port)
        status, response, headers = call("GET", "/health")
        check(status == 200 and response["data"]["status"] == "ready", "database-backed readiness")
        check(headers.get("Cache-Control") == "no-store" and headers.get("X-Content-Type-Options") == "nosniff", "API security headers")
        check(call("GET", "/missing")[0] == 404, "unknown route returns 404")
        check(call("GET", "/auth/login")[0] == 405, "wrong method returns 405")
        check(call("GET", "/auth/me")[0] == 401, "profile requires bearer token")
        check(call("GET", "/auth/me?access_token=untrusted")[0] == 401, "query-string tokens not accepted")
        check(call("POST", "/auth/login", headers={"Content-Type": "application/json"}, raw=b"{")[0] == 400, "malformed JSON rejected")
        check(call("POST", "/auth/login", headers={"Content-Type": "application/json"}, raw=b"[]")[0] == 400, "JSON array rejected")
        check(call("POST", "/auth/login", headers={"Content-Type": "text/plain"}, raw=b"{}")[0] == 415, "unsupported content type rejected")
        check(call("POST", "/auth/login", headers={"Content-Type": "application/json"}, raw=b"x" * 65537)[0] == 413, "oversized JSON rejected")
        email_address = "learner@example.test"
        password = secrets.token_hex(16)
        changed_password = secrets.token_hex(16)
        final_password = secrets.token_hex(16)
        registration = {"name": "Commerce Learner", "email": email_address, "password": password, "password_confirmation": password}
        check(call("POST", "/auth/register", registration | {"role": "admin"})[0] == 422, "registration cannot self-assign Admin role")
        check(call("POST", "/auth/register", registration | {"password": "short", "password_confirmation": "short"})[0] == 422, "weak registration password rejected")
        check(call("POST", "/auth/register", registration | {"email": "not-email"})[0] == 422, "invalid email rejected")
        check(call("POST", "/auth/register", registration | {"name": "Name\nInjected"})[0] == 422, "control characters rejected")
        status, response, _ = call("POST", "/auth/register", registration)
        user_id = response["data"]["user"]["id"]
        check(status == 201 and response["data"]["user"]["role"] == "student", "Student registration succeeds")
        check("password_hash" not in json.dumps(response) and "token_version" not in json.dumps(response), "private user fields excluded")
        check(call("POST", "/auth/register", registration | {"email": email_address.upper()})[0] == 409, "duplicate normalized email rejected")
        failed = call("POST", "/auth/login", {"email": email_address, "password": "wrong-password-123"})
        unknown = call("POST", "/auth/login", {"email": "absent@example.test", "password": "wrong-password-123"})
        check(failed[0] == unknown[0] == 401 and failed[1] == unknown[1], "unknown and incorrect login responses match")
        status, response, _ = call("POST", "/auth/login", {"email": email_address, "password": password})
        token = response["data"]["access_token"]
        check(status == 200 and response["data"]["expires_in"] == 7200, "login issues expiring bearer token")
        check(call("GET", "/auth/me", token=token)[1]["data"]["user"]["id"] == user_id, "authenticated profile loads")
        check(call("GET", "/auth/me", token=token[:-8] + "tampered")[0] == 401, "tampered token rejected over HTTP")
        name = "O'Reilly <Commerce>"
        check(call("PATCH", "/auth/me", {"name": name}, token)[1]["data"]["user"]["name"] == name, "profile text survives prepared SQL and JSON encoding")
        check(call("PATCH", "/auth/me", {"name": name, "role": "admin"}, token)[0] == 422, "profile cannot change role")
        change = {"current_password": "incorrect-current", "password": changed_password, "password_confirmation": changed_password}
        check(call("POST", "/auth/change-password", change, token)[0] == 422, "current password required for change")
        change["current_password"] = password
        status, response, _ = call("POST", "/auth/change-password", change, token)
        token2 = response["data"]["access_token"]
        check(status == 200 and call("GET", "/auth/me", token=token)[0] == 401, "password change revokes prior token")
        check(call("GET", "/auth/me", token=token2)[0] == 200, "password change returns valid replacement session")
        missing = call("POST", "/auth/forgot-password", {"email": "absent@example.test"})
        known = call("POST", "/auth/forgot-password", {"email": email_address})
        check(missing[0] == known[0] == 202 and missing[1] == known[1], "reset request response does not reveal account existence")
        reset1 = reset_token()
        check(reset1 not in json.dumps(known[1]), "reset token never appears in API response")
        check(sql("SELECT COUNT(*) FROM password_reset_tokens WHERE token_hash='" + hashlib.sha256(reset1.encode()).hexdigest() + "';") == "1", "only reset-token digest is stored")
        call("POST", "/auth/forgot-password", {"email": email_address})
        reset2 = reset_token()
        reset_body = {"token": reset1, "password": final_password, "password_confirmation": final_password}
        check(call("POST", "/auth/reset-password", reset_body)[0] == 422, "new reset request invalidates older link")
        reset_body["token"] = reset2
        check(call("POST", "/auth/reset-password", reset_body)[0] == 200, "valid single-use reset succeeds")
        check(call("POST", "/auth/reset-password", reset_body)[0] == 422, "reset token cannot be reused")
        check(call("GET", "/auth/me", token=token2)[0] == 401, "password reset revokes previous sessions")
        check(call("POST", "/auth/login", {"email": email_address, "password": changed_password})[0] == 401, "old password rejected after reset")
        status, response, _ = call("POST", "/auth/login", {"email": email_address, "password": final_password})
        token3 = response["data"]["access_token"]
        check(status == 200, "new password authenticates")
        call("POST", "/auth/forgot-password", {"email": email_address})
        reset3 = reset_token()
        digest = hashlib.sha256(reset3.encode()).hexdigest()
        sql("UPDATE password_reset_tokens SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR), expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE token_hash='" + digest + "';")
        check(call("POST", "/auth/reset-password", reset_body | {"token": reset3})[0] == 422, "expired reset token rejected")
        check(call("POST", "/auth/reset-password", reset_body | {"token": "bad-token"})[0] == 422, "malformed reset token rejected")
        check(call("POST", "/auth/reset-password", reset_body | {"token": "0" * 64})[0] == 422, "unknown reset token rejected")
        check(call("GET", "/auth/me", token=token3)[0] == 200, "failed reset does not revoke current session")
        preflight = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type"}
        status, _, response_headers = call("OPTIONS", "/auth/login", headers=preflight)
        check(status == 204 and response_headers.get("Access-Control-Allow-Origin") == "http://localhost:5173", "allowed CORS preflight")
        check(call("OPTIONS", "/auth/login", headers=preflight | {"Origin": "https://untrusted.example"})[0] == 403, "untrusted CORS origin rejected")
        check(call("OPTIONS", "/auth/login", headers=preflight | {"Access-Control-Request-Headers": "x-untrusted"})[0] == 403, "unapproved preflight header rejected")
        sql(f"UPDATE users SET is_active=0 WHERE id={user_id};")
        check(call("GET", "/auth/me", token=token3)[0] == 403, "existing token rejected after account deactivation")
        check(call("POST", "/auth/login", {"email": email_address, "password": final_password})[0] == 401, "inactive account cannot log in")
        inactive_response = call("POST", "/auth/forgot-password", {"email": email_address})
        check(inactive_response[1] == missing[1] and set(outbox.glob("*.eml")) == original_mail | test_mail, "inactive reset request is uniform and sends no email")
        sql(f"UPDATE users SET is_active=1,token_version=token_version+1 WHERE id={user_id};")
        check(call("GET", "/auth/me", token=token3)[0] == 401, "token version revokes signed token")
        throttle_email = "throttle@example.test"
        for _ in range(5):
            status, _, _ = call("POST", "/auth/login", {"email": throttle_email, "password": "wrong-password-123"})
            if status != 401:
                raise AssertionError("Configured login allowance")
        status, _, headers = call("POST", "/auth/login", {"email": throttle_email, "password": "wrong-password-123"})
        check(status == 429 and int(headers.get("Retry-After", "0")) > 0, "login lockout returns Retry-After")
        key = hmac.new(secret.encode(), ("login:account:" + throttle_email).encode(), hashlib.sha256).hexdigest()
        sql("UPDATE auth_rate_limits SET blocked_until=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE bucket_key='" + key + "';")
        check(call("POST", "/auth/login", {"email": throttle_email, "password": "wrong-password-123"})[0] == 401, "expired lockout permits retry")
        admin_password = secrets.token_hex(16)
        admin_environment = environment | {"ADMIN_EMAIL": "admin@example.test", "ADMIN_NAME": "Exam Admin", "ADMIN_PASSWORD": admin_password}
        created = subprocess.run([args.php, "bin/create-admin.php"], cwd=BACKEND, env=admin_environment, capture_output=True, text=True, timeout=15)
        check(created.returncode == 0 and admin_password not in created.stdout, "CLI creates Admin without printing password")
        status, response, _ = call("POST", "/auth/login", {"email": "admin@example.test", "password": admin_password})
        admin_token = response["data"]["access_token"]
        check(status == 200 and response["data"]["user"]["role"] == "admin", "bootstrapped Admin can authenticate")
        duplicate = subprocess.run([args.php, "bin/create-admin.php"], cwd=BACKEND, env=admin_environment | {"ADMIN_EMAIL": email_address}, capture_output=True, text=True, timeout=15)
        check(duplicate.returncode == 1 and sql(f"SELECT role FROM users WHERE id={user_id};") == "student", "bootstrap cannot promote an existing Student")
        check(sql("SELECT COUNT(*) FROM audit_logs WHERE action IN ('auth.registered','auth.password_changed','auth.password_reset','admin.bootstrapped');") == "4", "auth and bootstrap mutations are audited")
        audit_data = sql("SELECT metadata FROM audit_logs WHERE metadata IS NOT NULL;")
        check(all(value not in audit_data for value in [password, changed_password, final_password, token, reset1, reset2]), "audit metadata excludes passwords and bearer/reset tokens")
        check(sql("SELECT COUNT(*) FROM users WHERE password_hash NOT LIKE '$2y$12$%';") == "0", "account passwords use cost-12 bcrypt hashes")
        if args.with_student or args.with_admin or args.with_security:
            from student_http_checks import run_student_checks
            run_student_checks(args.php, environment, call, sql, check)
        if args.with_admin or args.with_security:
            from admin_http_checks import run_admin_checks
            run_admin_checks(args.php, environment, call, sql, check, runtime, admin_token)
        if args.with_security:
            from security_http_checks import run_security_checks
            test_mail.update(run_security_checks(args.php, environment, call, sql, check, runtime, admin_token))
        if args.with_integrity or args.with_security:
            from integrity_http_checks import run_integrity_checks
            run_integrity_checks(call, sql, check, admin_token)
        print(f"\n{count} HTTP/database/CLI checks passed. Diagnostics: {runtime}", flush=True)
    finally:
        if php_process is not None:
            php_process.terminate()
            php_process.wait(timeout=10)
        if mysql_process is not None:
            # Shutdown over the exact private loopback port, never a system service.
            admin = str(Path(args.mysql).with_name("mysqladmin.exe" if os.name == "nt" else "mysqladmin"))
            shutdown = subprocess.run([admin, "--no-defaults", "--protocol=TCP", "--host=127.0.0.1",
                f"--port={mysql_port}", "--user=root", "shutdown"], capture_output=True, timeout=15)
            if shutdown.returncode != 0:
                mysql_process.terminate()
            mysql_process.wait(timeout=15)
        mysql_log.close()
        php_log.close()
        # Only remove the exact test-created mail files, leaving preexisting mail alone.
        for path in test_mail:
            path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
