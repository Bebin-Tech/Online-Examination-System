"""Security regression scenarios using only the runner's isolated DB and storage.

Production TLS tests simulate a trusted terminating proxy over loopback; they do
not claim to verify a real host's certificate. Mail tests use file delivery or a
deliberately closed loopback SMTP port, never an external email service.
"""

import base64
from concurrent.futures import ThreadPoolExecutor
import email
import email.policy
import hashlib
import hmac
import json
from pathlib import Path
import re
import secrets
import subprocess
import urllib.error
import urllib.request

from run_auth_smoke import BACKEND, available_port, wait_for_port


def run_security_checks(php, environment, call, sql, check, runtime, admin_token):
    storage = runtime / "storage"
    outbox = storage / "mail"
    queue = storage / "mail-queue"
    queue.mkdir(parents=True, exist_ok=True)
    initial_mail = set(outbox.glob("*.eml"))
    password = secrets.token_hex(16)
    account = "queued-security@example.test"
    status, _, _ = call("POST", "/auth/register", {"name": "Security Learner", "email": account,
        "password": password, "password_confirmation": password})
    if status != 201:
        raise AssertionError("Security test account creation")
    logged = call("POST", "/auth/login", {"email": account, "password": password})[1]["data"]
    token = logged["access_token"]
    user_id = logged["user"]["id"]
    check(call("GET", "/auth/me", headers={"Authorization": "bearer " + token})[0] == 200,
          "Bearer authentication scheme is case-insensitive")
    check(call("GET", "/auth/me", headers={"Cookie": "access_token=" + token})[0] == 401,
          "ambient cookie alone cannot authenticate a request")
    check(call("GET", "/auth/me?access_token=" + token)[0] == 401, "URL token cannot authenticate a request")
    for origin in ["null", "*", "http://localhost:5173.attacker.test", "https://untrusted.example"]:
        status, _, headers = call("GET", "/health", headers={"Origin": origin})
        check(status == 403 and "Access-Control-Allow-Origin" not in headers, "CORS rejects a forged/unapproved origin: " + origin)
    headers = call("GET", "/health")[2]
    check("form-action 'none'" in headers.get("Content-Security-Policy", "")
          and "camera=()" in headers.get("Permissions-Policy", ""), "restrictive API CSP and permissions headers")
    check("Strict-Transport-Security" not in headers, "development HTTP does not advertise HSTS")
    check(call("GET", "/auth/me", token="x" * 5000)[0] == 401, "oversized Authorization rejected before JWT decode")
    check(call("GET", "/health", headers={"X-HTTP-Method-Override": "DELETE"})[0] == 400,
          "HTTP method override header cannot change routing")
    check(call("POST", "/auth/login", headers={"Content-Type": "application/x-www-form-urlencoded"}, raw=b"email=x&password=y")[0] == 415,
          "simple HTML form cannot invoke JSON login")
    for path in ["/.env", "/backend/.env", "/vendor/autoload.php", "/storage/logs/application.log",
                 "/database/database.sql", "/.git/config", "/src/Config/Config.php", "/../.env"]:
        check(call("GET", path, absolute=True)[0] == 404, "private source/data URL is not served: " + path)
    injection = call("GET", "/exams?search=%27%20OR%201%3D1%20--", token=token)
    check(injection[0] == 200 and injection[1]["data"]["pagination"]["total"] == 0,
          "SQL injection text remains a bound literal search")
    check(call("GET", "/admin/results?sort=submitted_at%3BDROP%20TABLE%20users", token=admin_token)[0] == 422,
          "SQL sort identifiers remain allowlisted")
    markup = '<script>alert("x")</script> Learner'
    status, response, headers = call("PATCH", "/auth/me", {"name": markup}, token)
    check(status == 200 and response["data"]["user"]["name"] == markup
          and headers.get_content_type() == "application/json" and headers.get("X-Content-Type-Options") == "nosniff",
          "stored markup roundtrips as JSON text rather than HTML")

    def key(bucket):
        return hmac.new(environment["JWT_SECRET"].encode(), bucket.encode(), hashlib.sha256).hexdigest()
    api_key = key("api-request:ip:127.0.0.1")
    auth_key = key("auth-request:ip:127.0.0.1")
    sql(f"UPDATE auth_rate_limits SET failures={environment['AUTH_IP_LIMIT']},window_started_at=UTC_TIMESTAMP(6),blocked_until=NULL WHERE bucket_key='{auth_key}';")
    throttled = call("POST", "/auth/login", headers={"Content-Type": "application/json"}, raw=b"{")
    check(throttled[0] == 429 and int(throttled[2].get("Retry-After", "0")) > 0,
          "malformed JSON cannot bypass auth request throttling")
    check(call("POST", "/auth/login", headers={"Content-Type": "application/json", "X-Forwarded-For": "203.0.113.8"}, raw=b"{")[0] == 429,
          "untrusted forwarded IP cannot bypass auth throttling")
    sql(f"DELETE FROM auth_rate_limits WHERE bucket_key='{auth_key}';")
    sql(f"UPDATE auth_rate_limits SET failures={environment['API_IP_LIMIT']},window_started_at=UTC_TIMESTAMP(6),blocked_until=NULL WHERE bucket_key='{api_key}';")
    check(call("GET", "/missing")[0] == 429, "generic unauthed/unknown routes are also rate limited")
    check(call("GET", "/health")[0] == 200 and call("POST", "/health", {})[0] == 429,
          "only GET readiness is exempt from the request limiter")
    sql(f"DELETE FROM auth_rate_limits WHERE bucket_key='{api_key}';")

    processes = []
    handles = []
    def server(overrides):
        port = available_port()
        log = (runtime / f"security-server-{port}.log").open("w", encoding="utf-8")
        handles.append(log)
        process = subprocess.Popen([php, "-S", f"127.0.0.1:{port}", "-t", "public", "public/index.php"],
            cwd=BACKEND, env=environment | overrides, stdout=log, stderr=log)
        processes.append(process)
        wait_for_port(process, port)
        return port
    def send(port, method, path, body=None, headers=None):
        request_headers = {"Content-Type": "application/json"} if body is not None else {}
        request_headers.update(headers or {})
        request = urllib.request.Request(f"http://127.0.0.1:{port}/api/v1" + path,
            json.dumps(body).encode() if body is not None else None, request_headers, method=method)
        try:
            response = urllib.request.urlopen(request, timeout=15)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            content = response.read()
            return response.status, json.loads(content) if content else None, response.headers
    def dispatch(overrides=None):
        result = subprocess.run([php, "bin/dispatch-reset-mail.php", "100"], cwd=BACKEND,
            env=environment | (overrides or {}), capture_output=True, text=True, timeout=25)
        return result.returncode, json.loads(result.stdout) if result.stdout.strip() else None
    def mail_token(path):
        message = email.message_from_bytes(path.read_bytes(), policy=email.policy.default)
        match = re.search(r"#token=([a-f0-9]{64})", message.get_content())
        if match is None:
            raise AssertionError("Reset fragment in dispatched mail")
        return match.group(1)
    try:
        production = {"APP_ENV": "production", "FRONTEND_URL": "https://exam.example.test",
            "CORS_ORIGINS": "https://exam.example.test", "MAIL_TRANSPORT": "smtp", "SMTP_HOST": "smtp.example.test"}
        direct = server(production)
        denied = send(direct, "GET", "/health")
        check(denied[0] == 403 and denied[1]["message"] == "HTTPS is required.", "production rejects plaintext HTTP without redirect")
        check(send(direct, "GET", "/health", headers={"X-Forwarded-Proto": "https"})[0] == 403,
              "untrusted forwarded protocol cannot satisfy production HTTPS")
        proxy = server(production | {"TRUSTED_PROXIES": "127.0.0.1/32"})
        accepted = send(proxy, "GET", "/health", headers={"X-Forwarded-Proto": "https", "Origin": "https://exam.example.test"})
        check(accepted[0] == 200 and accepted[2].get("Strict-Transport-Security") == "max-age=31536000",
              "trusted TLS terminator permits production requests with host-scoped HSTS")
        bad_config = server({"CORS_ORIGINS": "*"})
        unavailable = send(bad_config, "GET", "/health")
        check(unavailable[0] == 503 and unavailable[2].get("X-Frame-Options") == "DENY"
              and "JWT_SECRET" not in json.dumps(unavailable[1]) and "stack" not in json.dumps(unavailable[1]),
              "bad configuration fails closed with baseline headers and sanitized error")
        unavailable_db = server({"DB_PORT": str(available_port())})
        check(send(unavailable_db, "GET", "/health")[0] == 503
              and send(unavailable_db, "GET", "/auth/me", headers={"Authorization": "Bearer " + token})[0] == 503,
              "database connection failures return sanitized 503 for readiness and protected requests")
        queued = server({"RESET_DELIVERY": "queued"})
        known = send(queued, "POST", "/auth/forgot-password", {"email": account})
        known_path = next(queue.glob("*.job"))
        unknown = send(queued, "POST", "/auth/forgot-password", {"email": "absent-queued@example.test"})
        jobs = list(queue.glob("*.job"))
        check(known[0] == unknown[0] == 202 and known[1] == unknown[1], "queued reset responses do not disclose account existence")
        check(len(jobs) == 2 and len({path.stat().st_size for path in jobs}) == 1, "known and absent accounts queue equal-size encrypted jobs")
        check(all(account.encode() not in path.read_bytes() and b"#token=" not in path.read_bytes() for path in jobs)
              and set(outbox.glob("*.eml")) == initial_mail, "queued reset payloads are encrypted and not delivered inside HTTP")
        code, counts = dispatch()
        delivered = set(outbox.glob("*.eml")) - initial_mail
        check(code == 0 and counts["sent"] == 1 and counts["discarded"] == 1 and len(delivered) == 1,
              "worker dispatches only active known account mail")
        first_token = mail_token(next(iter(delivered)))
        check(dispatch()[1]["processed"] == 0, "consumed reset jobs are not replayed on a second dispatch")
        send(queued, "POST", "/auth/forgot-password", {"email": account})
        tampered = next(queue.glob("*.job"))
        envelope = json.loads(tampered.read_text())
        cipher = bytearray(base64.b64decode(envelope["ciphertext"]))
        cipher[10] ^= 255
        envelope["ciphertext"] = base64.b64encode(cipher).decode()
        tampered.write_text(json.dumps(envelope), encoding="utf-8")
        code, counts = dispatch()
        check(code == 0 and counts["sent"] == 0 and counts["discarded"] == 1,
              "authenticated encryption rejects modified queue content")
        send(queued, "POST", "/auth/forgot-password", {"email": account})
        send(queued, "POST", "/auth/forgot-password", {"email": account})
        code, counts = dispatch()
        check(code == 0 and counts["sent"] == 1 and counts["discarded"] == 1, "worker discards superseded reset links")
        current_mail = set(outbox.glob("*.eml")) - initial_mail - delivered
        reset = mail_token(next(iter(current_mail)))
        reset_password = secrets.token_hex(16)
        body = {"token": first_token, "password": reset_password, "password_confirmation": reset_password}
        check(call("POST", "/auth/reset-password", body)[0] == 422, "old dispatched reset link is invalid after a new request")
        check(call("POST", "/auth/reset-password", body | {"token": reset})[0] == 200, "queued email completes the normal single-use reset workflow")
        send(queued, "POST", "/auth/forgot-password", {"email": account})
        code, counts = dispatch({"MAIL_TRANSPORT": "smtp", "SMTP_HOST": "127.0.0.1", "SMTP_PORT": str(available_port()), "SMTP_USERNAME": ""})
        check(code == 1 and counts["retry"] == 1 and len(list(queue.glob("*.job"))) == 1,
              "SMTP failure retains encrypted job for retry without revealing a token")
        check(dispatch()[1]["sent"] == 1, "a later healthy dispatch delivers retained reset job")
        send(queued, "POST", "/auth/forgot-password", {"email": account})
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: dispatch(), range(2)))
        check(sum(counts["sent"] for _, counts in results) == 1, "parallel reset workers deliver one healthy job once")
        send(queued, "POST", "/auth/forgot-password", {"email": account})
        sql(f"UPDATE password_reset_tokens SET created_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 HOUR),expires_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND) WHERE user_id={user_id} AND used_at IS NULL;")
        check(dispatch()[1]["discarded"] == 1, "worker does not deliver expired reset credentials")
        send(queued, "POST", "/auth/forgot-password", {"email": account})
        check(dispatch({"JWT_SECRET": secrets.token_hex(32)})[1]["discarded"] == 1,
              "signing-key rotation makes old encrypted queue jobs unusable")
        old_bucket, blocked_bucket = secrets.token_hex(32), secrets.token_hex(32)
        old_digest, fresh_digest = secrets.token_hex(32), secrets.token_hex(32)
        sql(f"INSERT INTO auth_rate_limits (bucket_key,failures,window_started_at,updated_at) VALUES ('{old_bucket}',1,DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 3 DAY),DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 3 DAY)); "
            f"INSERT INTO auth_rate_limits (bucket_key,failures,window_started_at,updated_at,blocked_until) VALUES ('{blocked_bucket}',1,DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 3 DAY),DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 3 DAY),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY)); "
            f"INSERT INTO password_reset_tokens (user_id,token_hash,created_at,expires_at) VALUES ({user_id},'{old_digest}',DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 3 DAY),DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 DAY)),({user_id},'{fresh_digest}',UTC_TIMESTAMP(6),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 HOUR));")
        cleaned = subprocess.run([php, "bin/prune-security-state.php", "1000"], cwd=BACKEND, env=environment,
            capture_output=True, text=True, timeout=15)
        check(cleaned.returncode == 0 and json.loads(cleaned.stdout)["rate_limits_removed"] >= 1
              and sql(f"SELECT COUNT(*) FROM auth_rate_limits WHERE bucket_key='{old_bucket}';") == "0",
              "maintenance removes old unblocked throttle buckets")
        check(sql(f"SELECT COUNT(*) FROM auth_rate_limits WHERE bucket_key='{blocked_bucket}';") == "1"
              and sql(f"SELECT COUNT(*) FROM password_reset_tokens WHERE token_hash='{fresh_digest}';") == "1"
              and sql(f"SELECT COUNT(*) FROM password_reset_tokens WHERE token_hash='{old_digest}';") == "0",
              "maintenance preserves active locks/tokens while deleting old expired reset state")
        lines = (storage / "logs/application.log").read_text(encoding="utf-8")
        check("security.request_rejected" in lines and all(value not in lines for value in
            [password, token, admin_token, reset, first_token, account, "203.0.113.8"]),
            "security logs use request IDs and hashed clients without credential/address payloads")
        return set(outbox.glob("*.eml")) - initial_mail
    finally:
        for process in processes:
            process.terminate()
            process.wait(timeout=10)
        for handle in handles:
            handle.close()
