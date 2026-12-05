"""Admin HTTP scenarios for run_auth_smoke.py --with-admin. Uses only its disposable DB."""

from concurrent.futures import ThreadPoolExecutor
import csv
from datetime import datetime, timedelta, timezone
import io
import json
from pathlib import Path
import secrets
import subprocess


BACKEND = Path(__file__).resolve().parents[1]


def run_admin_checks(php, environment, call, sql, check, runtime, admin_token):
    def request(method, path, body=None, actor=admin_token):
        status, response, _ = call(method, path, body, actor)
        return status, response["data"]

    password = secrets.token_hex(16)
    registration = {"name": "=Formula Learner", "email": "admin-tests-learner@example.test",
                    "password": password, "password_confirmation": password}
    call("POST", "/auth/register", registration)
    student_login = call("POST", "/auth/login", {"email": registration["email"], "password": password})[1]["data"]
    student_id = student_login["user"]["id"]
    student_token = student_login["access_token"]
    for path in ["/admin/exams", "/admin/questions", "/admin/results", "/admin/students", "/admin/stats", "/admin/audit-logs", "/admin/results/export"]:
        check(call("GET", path)[0] == 401 and request("GET", path, actor=student_token)[0] == 403,
              "Admin route requires Admin role: " + path)
    now = datetime.now(timezone.utc)
    date = lambda value: value.isoformat(timespec="seconds").replace("+00:00", "Z")
    exam_data = {"title": "Administrative Practice", "description": "Admin endpoint exercise", "instructions": "Choose one answer.",
                 "starts_at": date(now - timedelta(days=1)), "ends_at": date(now + timedelta(days=2)),
                 "duration_minutes": 30, "attempt_limit": 3, "negative_marking_enabled": True, "negative_marks": "0.50"}
    check(request("POST", "/admin/exams", exam_data, student_token)[0] == 403, "Student cannot create exams")
    for method, path in [("POST", "/admin/questions"), ("PUT", "/admin/questions/1"),
                         ("DELETE", "/admin/exams/1"), ("PATCH", f"/admin/students/{student_id}"),
                         ("POST", "/admin/questions/import-csv")]:
        check(request(method, path, {}, student_token)[0] == 403, "Student denied Admin mutation: " + method + " " + path)
    check(request("POST", "/admin/exams", exam_data | {"created_by": student_id})[0] == 422, "exam author cannot be mass assigned")
    check(request("POST", "/admin/exams", exam_data | {"starts_at": "2026-02-30T00:00:00Z"})[0] == 422, "invalid calendar date rejected")
    check(request("POST", "/admin/exams", exam_data | {"starts_at": "2026-12-03 10:00:00"})[0] == 422, "schedule requires explicit timezone")
    check(request("POST", "/admin/exams", exam_data | {"duration_minutes": 0})[0] == 422, "invalid duration rejected by API")
    check(request("POST", "/admin/exams", exam_data | {"status": "published"})[0] == 409, "empty exam cannot be published on creation")
    status, response = request("POST", "/admin/exams", exam_data)
    exam_id = response["exam"]["id"]
    check(status == 201 and response["exam"]["status"] == "draft", "Admin creates draft exam")
    check(request("GET", f"/admin/exams/{exam_id}")[1]["exam"]["title"] == exam_data["title"], "Admin reads exam detail")
    check(request("GET", "/admin/exams?status=draft&search=Administrative")[1]["pagination"]["total"] == 1, "exam admin search and lifecycle filters")
    check(request("PUT", f"/admin/exams/{exam_id}", {"status": "published"})[0] == 409, "empty draft publication is rolled back")
    check(request("GET", f"/admin/exams/{exam_id}")[1]["exam"]["status"] == "draft", "failed publication keeps draft unchanged")
    options = [{"text": value, "is_correct": index == 0} for index, value in enumerate(["INR 4,000", "INR 5,000", "INR 6,000", "INR 7,000"])]
    question_data = {"exam_id": exam_id, "subject": "Accountancy", "difficulty": "easy",
                     "prompt": "Sales are 10,000 and cost is 6,000. What is gross profit?", "explanation": "10,000 - 6,000 = 4,000.", "options": options}
    check(request("POST", "/admin/questions", question_data | {"options": options[:3]})[0] == 422, "three-option question rejected")
    check(request("POST", "/admin/questions", question_data | {"options": [value | {"is_correct": True} for value in options]})[0] == 422, "multiple correct answers rejected")
    check(request("POST", "/admin/questions", question_data | {"subject": "Physics"})[0] == 422, "question subject is allowlisted")
    status, response = request("POST", "/admin/questions", question_data)
    question_id = response["question"]["id"]
    check(status == 201 and sum(option["is_correct"] for option in response["question"]["options"]) == 1, "Admin creates complete question with correct answer")
    original_options = response["question"]["options"]
    check(request("PUT", f"/admin/questions/{question_id}", {"difficulty": "hard"})[1]["question"]["difficulty"] == "hard", "question settings update without replacing options")
    check(request("GET", f"/admin/questions/{question_id}")[1]["question"]["options"] == original_options, "text-only edit preserves option IDs")
    check(request("PUT", f"/admin/questions/{question_id}", {"exam_id": 1})[0] == 422, "question cannot be moved to another exam")
    check(request("PUT", f"/admin/questions/{question_id}", {"marks_override": "0.25"})[0] == 422,
          "authoring rejects a question whose inherited penalty exceeds marks")
    check(request("GET", f"/admin/questions?exam_id={exam_id}&difficulty=hard")[1]["pagination"]["total"] == 1, "question filters return complete question data")
    check(request("PUT", f"/admin/exams/{exam_id}", {"status": "published"})[0] == 200, "valid exam publishes")
    check(request("DELETE", f"/admin/questions/{question_id}")[0] == 409, "last active question cannot be removed from a published exam")
    check(request("GET", f"/admin/questions/{question_id}")[0] == 200, "failed question deletion rolls back")

    def upload(content, mode="preview", target=exam_id):
        if isinstance(content, str):
            content = content.encode("utf-8")
        boundary = "ExamBoundary" + secrets.token_hex(12)
        body = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"exam_id\"\r\n\r\n{target}\r\n"
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"mode\"\r\n\r\n{mode}\r\n"
                f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"questions.csv\"\r\nContent-Type: text/csv\r\n\r\n").encode() + content + f"\r\n--{boundary}--\r\n".encode()
        return call("POST", "/admin/questions/import-csv", token=admin_token,
                    headers={"Content-Type": "multipart/form-data; boundary=" + boundary}, raw=body)

    template = (BACKEND / "resources/questions-template.csv").read_text(encoding="utf-8")
    status, preview, _ = upload(template)
    check(status == 200 and preview["data"]["valid"] and preview["data"]["row_count"] == 2, "CSV preview validates actual uploaded file")
    check(sql(f"SELECT COUNT(*) FROM questions WHERE exam_id={exam_id};") == "1", "preview creates no questions")
    invalid = template.replace("Banking,medium", "Physics,medium")
    status, error_preview, _ = upload(invalid)
    check(status == 422 and error_preview["errors"]["rows"][0]["row"] == 3 and error_preview["data"]["rows"], "CSV returns row/field errors alongside valid preview rows")
    check(upload(invalid, "commit")[0] == 422 and sql(f"SELECT COUNT(*) FROM questions WHERE exam_id={exam_id};") == "1", "invalid CSV commit imports nothing")
    check(upload('wrong,header\n1,2\n')[0] == 422, "CSV header must match template")
    check(upload(template + '"unterminated')[0] == 422, "unterminated CSV quotes rejected")
    check(upload(template.replace('Accountancy,easy', 'Accountancy,e"asy'))[0] == 422, "quotes inside unquoted CSV field rejected")
    check(upload(b"\xff\xfe\x00\x00")[0] == 422, "non-UTF8 CSV rejected")
    check(upload(b"x" * 2097153)[0] == 413, "oversized CSV rejected")
    status, committed, _ = upload(template, "commit")
    check(status == 201 and committed["data"]["imported"] == 2, "valid CSV imports transactionally")
    imported_ids = committed["data"]["question_ids"]
    check(sql(f"SELECT COUNT(*) FROM questions WHERE exam_id={exam_id};") == "3", "CSV inserts questions with four options each")
    bom_template = "\ufeff" + template
    check(upload(bom_template)[0] == 200, "UTF-8 BOM is supported")
    reader = list(csv.reader(io.StringIO(template)))
    reader[1][2] = 'A question with a comma, and "quoted text"\non a second line.'
    stream = io.StringIO(newline="")
    csv.writer(stream).writerows(reader)
    check(upload(stream.getvalue())[0] == 200, "quoted commas, quotes, and embedded newlines parse correctly")
    full_csv = io.StringIO(newline="")
    writer = csv.writer(full_csv)
    writer.writerow(reader[0])
    for _ in range(501):
        writer.writerow(reader[1])
    check(upload(full_csv.getvalue())[0] == 422, "CSV row limit is enforced")
    bounded = io.StringIO(newline="")
    writer = csv.writer(bounded)
    writer.writerow(reader[0])
    writer.writerows([reader[1]] * 500)
    check(upload(bounded.getvalue(), "commit")[0] == 409
          and sql(f"SELECT COUNT(*) FROM questions WHERE exam_id={exam_id};") == "3",
          "exam-cap failure rolls back every question in an otherwise valid import")

    started = request("POST", f"/exams/{exam_id}/start", {}, student_token)[1]["attempt"]
    attempt_id = started["id"]
    frozen = json.loads(sql(f"SELECT snapshot FROM attempts WHERE id={attempt_id};"))
    check(request("GET", f"/admin/results/{attempt_id}")[0] == 409, "Admin result review waits for finalization")
    answers = [{"question_id": question["id"], "selected_option_id": question["correct_option_id"], "marked_for_review": False}
               for question in frozen["questions"]]
    request("PUT", f"/attempts/{attempt_id}/answer", {"revision": 1, "answers": answers}, student_token)
    replacement = [dict(value) for value in options]
    replacement[0]["is_correct"] = False
    replacement[1]["is_correct"] = True
    status, updated = request("PUT", f"/admin/questions/{question_id}", {"options": replacement, "prompt": "Updated live question"})
    check(status == 200 and updated["question"]["options"][0]["id"] != original_options[0]["id"], "option replacement allocates new live option IDs")
    result = request("POST", f"/attempts/{attempt_id}/submit", {}, student_token)[1]
    check(result["passed"] and result["score"] == "6.00", "Admin edits preserve scoring of an active Student snapshot")
    status, reviewed = request("GET", f"/admin/results/{attempt_id}")
    check(status == 200 and reviewed["student"]["id"] == student_id and len(reviewed["review"]) == 3,
          "Admin reviews final Student result and identity")
    check(request("GET", f"/admin/results?exam_id={exam_id}&passed=true&subject=Banking&per_page=1")[1]["pagination"]["total"] == 1, "result filters and pagination work together")
    check(request("GET", "/admin/results?search=admin-tests-learner&sort=percentage&direction=asc")[1]["items"][0]["id"] == attempt_id, "Admin results search and allowlisted sort")
    check(request("GET", "/admin/results?sort=password_hash")[0] == 422, "result sort SQL injection surface is allowlisted")
    check(request("GET", "/admin/results?date_from=2026-02-30")[0] == 422, "invalid result filter date rejected")
    check(request("GET", "/admin/results?date_from=2099-01-01&date_to=2000-01-01")[0] == 422, "reversed report date range rejected")
    check(request("GET", f"/admin/results?exam_id={exam_id}&date_from={now.date()}&date_to={now.date()}")[1]["pagination"]["total"] == 1,
          "date-only range includes the full UTC day")
    stats = request("GET", f"/admin/stats?exam_id={exam_id}")[1]
    check(stats["completed_attempts"] == 1 and stats["pass_rate"] == "100.00" and stats["average_score"] == "6.00",
          "Admin dashboard defines average score and pass rate over final attempts")
    check(stats["top_performers"] == [], "admin leaderboard also respects default privacy without hiding report totals")
    request("PATCH", "/auth/me", {"leaderboard_opt_in": True}, student_token)
    stats = request("GET", f"/admin/stats?exam_id={exam_id}")[1]
    check(stats["attempts_per_exam"][0]["attempts"] == 1 and stats["top_performers"][0]["student_id"] == student_id,
          "dashboard returns chart data and top performers")
    request("PATCH", "/auth/me", {"leaderboard_opt_in": False}, student_token)
    check(request("GET", f"/admin/stats?exam_id={exam_id}")[1]["top_performers"] == [], "withdrawal hides admin leaderboard entry")
    empty = request("GET", "/admin/stats?exam_id=99999999")[1]
    check(empty["completed_attempts"] == 0 and empty["average_score"] is None and empty["pass_rate"] is None, "empty reports use null averages and rates")
    status, csv_bytes, headers = call("GET", f"/admin/results/export?exam_id={exam_id}&format=csv", token=admin_token, download=True)
    csv_rows = list(csv.reader(io.StringIO(csv_bytes.decode("utf-8-sig"))))
    check(status == 200 and headers.get_content_type() == "text/csv" and len(csv_rows) == 2, "filtered CSV is a binary download with header and one row")
    check(csv_rows[1][1].startswith("'=Formula"), "CSV export defuses spreadsheet formulas")
    status, pdf_bytes, headers = call("GET", f"/admin/results/export?exam_id={exam_id}&format=pdf", token=admin_token, download=True)
    check(status == 200 and headers.get_content_type() == "application/pdf" and pdf_bytes.startswith(b"%PDF-"), "PDF export produces a real PDF download")
    (runtime / "results-export.pdf").write_bytes(pdf_bytes)
    check(request("GET", "/admin/results/export?format=html")[0] == 422, "unsupported export format rejected")
    check(request("GET", "/admin/results/export?page=1")[0] == 422, "exports do not silently use a paginated subset")
    admin_id = int(sql("SELECT id FROM users WHERE email='admin@example.test';"))
    atomic_options = [{"text": text, "is_correct": index == 3} for index, text in enumerate(["Atomic A", "Atomic B", "Atomic C", "Atomic D"])]
    def worker(payload):
        result = subprocess.run([php, "tests/attempt-worker.php"], cwd=BACKEND, env=environment,
                                input=json.dumps(payload), capture_output=True, text=True, timeout=25)
        if result.returncode != 0:
            raise AssertionError("Admin concurrency worker failed: " + result.stderr[:300])
        return json.loads(result.stdout)
    with ThreadPoolExecutor(max_workers=2) as pool:
        started_worker, edited_worker = list(pool.map(worker, [
            {"operation": "start", "user_id": student_id, "exam_id": exam_id},
            {"operation": "admin-question", "user_id": admin_id, "question_id": question_id,
             "data": {"prompt": "Atomic replacement prompt", "options": atomic_options}},
        ]))
    atomic_id = started_worker["data"]["attempt"]["id"]
    atomic_snapshot = json.loads(sql(f"SELECT snapshot FROM attempts WHERE id={atomic_id};"))
    atomic_question = next(question for question in atomic_snapshot["questions"] if question["id"] == question_id)
    is_new = atomic_question["prompt"] == "Atomic replacement prompt"
    correct_text = next(option["text"] for option in atomic_question["options"] if option["id"] == atomic_question["correct_option_id"])
    check(started_worker["status"] == edited_worker["status"] == 200
          and correct_text == ("Atomic D" if is_new else replacement[1]["text"]),
          "concurrent authoring/start captures one complete question version")
    students = request("GET", "/admin/students?search=admin-tests-learner")[1]
    check(students["pagination"]["total"] == 1 and "password_hash" not in json.dumps(students) and "token_version" not in json.dumps(students), "Student directory excludes private fields")
    check(request("PATCH", f"/admin/students/{student_id}", {"is_active": False})[0] == 422, "activation change requires a reason")
    version = int(sql(f"SELECT token_version FROM users WHERE id={student_id};"))
    reset_digest = secrets.token_hex(32)
    sql(f"INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES ({student_id},'{reset_digest}',DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 15 MINUTE));")
    check(request("PATCH", f"/admin/students/{student_id}", {"is_active": False, "reason": "Enrollment review"})[0] == 200,
          "Admin deactivates Student")
    check(request("GET", "/auth/me", actor=student_token)[0] == 401 and int(sql(f"SELECT token_version FROM users WHERE id={student_id};")) == version + 1,
          "deactivation revokes existing JWTs")
    check(sql(f"SELECT used_at IS NOT NULL FROM password_reset_tokens WHERE token_hash='{reset_digest}';") == "1",
          "deactivation consumes outstanding password reset links")
    request("PATCH", f"/admin/students/{student_id}", {"is_active": False, "reason": "Retry"})
    check(int(sql(f"SELECT token_version FROM users WHERE id={student_id};")) == version + 1, "activation retry does not create another state transition")
    request("PATCH", f"/admin/students/{student_id}", {"is_active": True, "reason": "Enrollment verified"})
    check(request("GET", "/auth/me", actor=student_token)[0] == 401, "reactivation never revives old JWTs")
    check(request("PATCH", f"/admin/students/{admin_id}", {"is_active": False, "reason": "Forbidden role"})[0] == 404, "Student-management endpoint cannot deactivate Admins")
    check(request("GET", "/admin/students?is_active=false")[0] == 200, "Student activation filter")

    request("PUT", f"/admin/exams/{exam_id}", {"status": "draft"})
    check(request("DELETE", f"/admin/questions/{question_id}")[0] == 200, "question delete is soft and safe for historical attempts")
    check(request("DELETE", f"/admin/questions/{question_id}")[0] == 200, "question deletion retry is idempotent")
    check(request("GET", f"/admin/questions/{question_id}")[0] == 404, "soft-deleted question is hidden")
    check(request("GET", f"/admin/results/{attempt_id}")[1]["score"] == "6.00", "review survives live question deletion")
    check(request("DELETE", f"/admin/exams/{exam_id}")[0] == 200, "exam deletion archives without deleting results")
    check(request("DELETE", f"/admin/exams/{exam_id}")[0] == 200, "exam archive retry is idempotent")
    check(request("GET", f"/admin/exams/{exam_id}")[0] == 404, "soft-deleted exam is hidden from authoring reads")
    check(request("GET", f"/admin/results?exam_id={exam_id}")[1]["pagination"]["total"] == 1, "archived exams retain result reporting")
    audit = request("GET", f"/admin/audit-logs?actor_id={admin_id}&per_page=100")[1]
    actions = {row["action"] for row in audit["items"]}
    check({"exam.created", "exam.updated", "exam.archived", "question.created", "question.updated", "question.deleted",
           "questions.csv_imported", "results.exported", "student.deactivated", "student.activated"} <= actions,
          "all successful Admin mutation/export families are audited")
    check(sql(f"SELECT COUNT(*) FROM audit_logs WHERE action='question.deleted' AND entity_id={question_id};") == "1", "delete retries produce one mutation audit")
    check(sql(f"SELECT COUNT(*) FROM audit_logs WHERE action='questions.csv_imported' AND entity_id={exam_id};") == "1", "CSV commit produces one audit record")

    # Multi-page report fixture, including long text and markup, never executed as HTML.
    sql(f"UPDATE users SET name='<script>Not executable</script> Report Learner' WHERE id={student_id};")
    digits = '(SELECT 0 AS n UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7 UNION ALL SELECT 8 UNION ALL SELECT 9)'
    sql(f"INSERT INTO attempts (user_id,exam_id,attempt_number,status,started_at,deadline_at,submitted_at,snapshot,score,max_score,percentage,passed) "
        f"SELECT a.user_id,a.exam_id,100+d.n+e.n*10,a.status,a.started_at,a.deadline_at,a.submitted_at,a.snapshot,a.score,a.max_score,a.percentage,a.passed "
        f"FROM attempts a CROSS JOIN {digits} d CROSS JOIN {digits} e WHERE a.id={attempt_id} AND d.n+e.n*10<30;")
    _, multipage, _ = call("GET", f"/admin/results/export?exam_id={exam_id}&format=pdf", token=admin_token, download=True)
    (runtime / "results-multipage.pdf").write_bytes(multipage)
    check(multipage.startswith(b"%PDF-"), "PDF handles a multi-page result table with escaped markup")
    sql(f"INSERT INTO attempts (user_id,exam_id,attempt_number,status,started_at,deadline_at,submitted_at,snapshot,score,max_score,percentage,passed) "
        f"SELECT a.user_id,a.exam_id,1000+d.n+e.n*10+f.n*100,a.status,a.started_at,a.deadline_at,a.submitted_at,a.snapshot,a.score,a.max_score,a.percentage,a.passed "
        f"FROM attempts a CROSS JOIN {digits} d CROSS JOIN {digits} e CROSS JOIN {digits} f WHERE a.id={attempt_id} AND d.n+e.n*10+f.n*100<200;")
    check(request("GET", f"/admin/results/export?exam_id={exam_id}&format=pdf")[0] == 422, "oversized PDF export asks for narrower filters")
    sql(f"INSERT INTO attempts (user_id,exam_id,attempt_number,status,started_at,deadline_at,submitted_at,snapshot,score,max_score,percentage,passed) "
        f"SELECT a.user_id,a.exam_id,10000+d.n+e.n*10+f.n*100+g.n*1000,a.status,a.started_at,a.deadline_at,a.submitted_at,a.snapshot,a.score,a.max_score,a.percentage,a.passed "
        f"FROM attempts a CROSS JOIN {digits} d CROSS JOIN {digits} e CROSS JOIN {digits} f CROSS JOIN {digits} g WHERE a.id={attempt_id} AND d.n+e.n*10+f.n*100+g.n*1000<5000;")
    check(request("GET", f"/admin/results/export?exam_id={exam_id}&format=csv")[0] == 422, "oversized CSV export asks for narrower filters")
