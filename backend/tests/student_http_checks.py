"""Student API/concurrency scenarios invoked by run_auth_smoke.py --with-student.

All direct SQL mutations are fixtures inside that runner's private database.
Concurrent service workers use separate PHP processes and real MySQL row locks.
"""

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import secrets
import subprocess


BACKEND = Path(__file__).resolve().parents[1]


def run_student_checks(php, environment, call, sql, check):
    def account(email_address):
        password = secrets.token_hex(16)
        status, response, _ = call("POST", "/auth/register", {
            "name": "Attempt Learner", "email": email_address,
            "password": password, "password_confirmation": password,
        })
        if status != 201:
            raise AssertionError("Student test account creation")
        user_id = response["data"]["user"]["id"]
        status, response, _ = call("POST", "/auth/login", {"email": email_address, "password": password})
        if status != 200:
            raise AssertionError("Student test login")
        return user_id, response["data"]["access_token"]

    user_id, token = account("attempts@example.test")
    other_id, other_token = account("other-attempts@example.test")

    def request(method, path, body=None, actor=token):
        status, response, _ = call(method, path, body, actor)
        return status, response["data"]

    def snapshot(attempt_id):
        return json.loads(sql(f"SELECT snapshot FROM attempts WHERE id={attempt_id};"))

    def choice(question, correct=True, review=False):
        selected = question["correct_option_id"] if correct else next(
            option["id"] for option in question["options"] if option["id"] != question["correct_option_id"])
        return {"question_id": question["id"], "selected_option_id": selected, "marked_for_review": review}

    def save(attempt_id, revision, answers, actor=token):
        return request("PUT", f"/attempts/{attempt_id}/answer", {"revision": revision, "answers": answers}, actor)

    def private_keys(value):
        keys = set()
        if isinstance(value, dict):
            keys |= set(value)
            for nested in value.values():
                keys |= private_keys(nested)
        elif isinstance(value, list):
            for nested in value:
                keys |= private_keys(nested)
        return keys

    forbidden = {"correct_option_id", "explanation", "snapshot", "is_correct", "awarded_marks"}
    check(call("GET", "/exams")[0] == 401, "exam catalog requires authentication")
    check(request("GET", "/my-stats")[1]["completed_attempts"] == 0, "new Student has empty statistics")
    status, listing = request("GET", "/exams")
    check(status == 200 and listing["pagination"]["total"] == 3, "published exam catalog is paginated")
    check(not (private_keys(listing) & forbidden), "catalog excludes all grading secrets")
    for exam in listing["items"]:
        expected = sql(f"SELECT DISTINCT subject FROM questions WHERE exam_id={exam['id']} AND is_active=1 AND deleted_at IS NULL ORDER BY subject;").splitlines()
        check(exam["subjects"] == expected and request("GET", f"/exams/{exam['id']}")[1]["exam"]["subjects"] == expected, "list and detail include every active subject")
    check(request("GET", "/exams?subject=Banking")[1]["pagination"]["total"] == 1, "catalog filters by question subject")
    check(request("GET", "/exams?availability=upcoming")[1]["items"][0]["id"] == 2, "upcoming schedule filter")
    check(request("GET", "/exams?search=Accountancy")[1]["pagination"]["total"] == 1, "catalog title search")
    check(request("GET", "/exams?search=%25")[1]["pagination"]["total"] == 0, "LIKE wildcards are treated as search text")
    check(request("GET", "/exams?per_page=1&page=2")[1]["pagination"]["total_pages"] == 3, "catalog pagination retains total")
    for path in ["/exams?page=0", "/exams?per_page=101", "/exams?subject=Physics", "/exams?availability=bad",
                 "/exams?sort=title", "/exams?subject[]=Banking"]:
        check(request("GET", path)[0] == 422, "invalid/unknown catalog query rejected: " + path)
    check(request("GET", "/exams/999999")[0] == 404, "missing exam returns 404")
    status, detail = request("GET", "/exams/1")
    check(status == 200 and detail["exam"]["can_start"] and detail["exam"]["max_score"] == "24.00", "exam details expose eligibility and maximum marks")
    check(request("POST", "/exams/2/start", {})[0] == 409, "future exam cannot start")
    check(request("POST", "/exams/1/start", {"duration_minutes": 999})[0] == 422, "client cannot override timer settings")
    status, started = request("POST", "/exams/1/start", {})
    attempt = started["attempt"]
    attempt_id = attempt["id"]
    frozen = snapshot(attempt_id)
    check(status == 201 and len(attempt["questions"]) == 12, "start creates an ordered twelve-question attempt")
    check(started["session"]["expires_in"] >= 2700, "start returns a session covering deadline and submission")
    check(not (private_keys(attempt) & forbidden), "start never exposes correct answers or explanations")
    check(sql(f"SELECT COUNT(*) FROM attempt_answers WHERE attempt_id={attempt_id};") == "12", "all snapshot questions receive answer rows")
    check(request("GET", f"/attempts/{attempt_id}/result")[0] == 409, "pre-submission result review denied")
    status, resumed = request("POST", "/exams/1/start", {})
    check(status == 200 and resumed["attempt"]["id"] == attempt_id, "duplicate start resumes existing attempt")
    check(resumed["attempt"]["questions"] == attempt["questions"], "stored shuffle order survives repeated start")
    for method, path, body in [
        ("GET", f"/attempts/{attempt_id}", None),
        ("GET", f"/attempts/{attempt_id}/result", None),
        ("PUT", f"/attempts/{attempt_id}/answer", {"revision": 1, "answers": [choice(frozen["questions"][0])]}),
        ("POST", f"/attempts/{attempt_id}/submit", {}),
    ]:
        check(request(method, path, body, other_token)[0] == 404, "cross-user attempt access denied: " + method + " " + path)
    first, second, third = frozen["questions"][:3]
    changes = [choice(first, review=True), choice(second), choice(third, correct=False)]
    check(save(attempt_id, 1, changes)[0] == 200, "batched answers and review flags save")
    check(save(attempt_id, 1, changes)[0] == 200, "identical revision retry is idempotent")
    check(save(attempt_id, 1, [choice(first, correct=False)])[0] == 409, "same revision cannot overwrite different content")
    check(save(attempt_id, 3, changes)[0] == 409, "revision gaps rejected")
    check(save(attempt_id, 2, [choice(first), choice(first)])[0] == 422, "duplicate question IDs rejected")
    check(save(attempt_id, 2, [{"question_id": first["id"], "selected_option_id": 9999999, "marked_for_review": False}])[0] == 422, "option must belong to snapshot question")
    check(save(attempt_id, 2, [{"question_id": 999999, "selected_option_id": None, "marked_for_review": False}])[0] == 422, "question must belong to saved attempt")
    check(save(attempt_id, 2, [choice(first) | {"is_correct": True}])[0] == 422, "client-supplied grading rejected")
    check(save(attempt_id, 2, [choice(first) | {"marked_for_review": 1}])[0] == 422, "review flag requires boolean")
    check(save(attempt_id, "2", [choice(first)])[0] == 422, "revision requires an integer JSON value")
    check(save(attempt_id, 2, [choice(first)] * 101)[0] == 422, "answer batch is bounded")
    invalid_batch = [choice(first, correct=False), choice(second) | {"selected_option_id": 9999999}]
    check(save(attempt_id, 2, invalid_batch)[0] == 422
          and request("GET", f"/attempts/{attempt_id}")[1]["attempt"]["answer_revision"] == 1,
          "invalid batch commits no answers or revision")
    clear = {"question_id": first["id"], "selected_option_id": None, "marked_for_review": True}
    check(save(attempt_id, 2, [clear])[0] == 200, "answer can be cleared while review flag remains")
    check(save(attempt_id, 3, [choice(first, review=True)])[0] == 200, "cleared answer can be selected again")
    check(save(attempt_id, 2, [clear])[0] == 409, "older revision cannot undo a later save")
    reloaded = request("GET", f"/attempts/{attempt_id}")[1]["attempt"]
    saved_first = next(item for item in reloaded["questions"] if item["id"] == first["id"])
    check(reloaded["answer_revision"] == 3 and saved_first["marked_for_review"] and saved_first["selected_option_id"] == first["correct_option_id"], "refresh restores answer, review flag, and revision")
    check(request("GET", "/exams/1")[1]["exam"]["can_resume"], "catalog reports active attempt")

    # Simulate authoring edits while the attempt is active; the old snapshot must win.
    replacement = next(option["id"] for option in first["options"] if option["id"] != first["correct_option_id"])
    sql(f"UPDATE options SET is_correct=0 WHERE question_id={first['id']}; UPDATE options SET is_correct=1 WHERE id={replacement}; "
        f"UPDATE questions SET prompt='Edited live prompt',marks_override=3.00 WHERE id={first['id']}; "
        "UPDATE exams SET title='Edited live title',pass_percentage=99.00,marks_per_question=3.00 WHERE id=1;")
    check(request("GET", f"/attempts/{attempt_id}")[1]["attempt"]["questions"] == reloaded["questions"], "live authoring edits do not alter an active snapshot")
    check(request("POST", f"/attempts/{attempt_id}/submit", {"answers": changes})[0] == 422, "submission accepts saved answers only")
    status, result = request("POST", f"/attempts/{attempt_id}/submit", {})
    check(status == 200 and result["score"] == "3.50" and result["max_score"] == "24.00", "server grades saved snapshot with negative marking")
    check(result["correct"] == 2 and result["wrong"] == 1 and result["unanswered"] == 9, "result answer counts include unanswered questions")
    check(result["percentage"] == "14.58" and not result["passed"], "result percentage and pass state are server-derived")
    check(len(result["review"]) == 12 and len(result["subjects"]) == 2 and "correct_option_id" in result["review"][0], "submitted result includes explanations and subject breakdown")
    check(result["exam"]["title"] == frozen["exam"]["title"] and result["exam"]["pass_percentage"] == "40.00", "historical title and pass threshold are immutable")
    repeated = request("POST", f"/attempts/{attempt_id}/submit", {})[1]
    check(repeated["score"] == result["score"] and repeated["submitted_at"] == result["submitted_at"], "double submission preserves original result and timestamp")
    check(sql(f"SELECT COUNT(*) FROM audit_logs WHERE entity_type='attempt' AND entity_id={attempt_id} AND action='attempt.submitted';") == "1", "submission is audited exactly once")
    check(save(attempt_id, 4, [choice(first)])[0] == 409, "terminal answers are immutable")
    check(not (private_keys(request("GET", f"/attempts/{attempt_id}")[1]) & forbidden), "terminal resume still uses safe response mapper")
    sql(f"UPDATE options SET is_correct=0 WHERE question_id={first['id']}; UPDATE options SET is_correct=1 WHERE id={first['correct_option_id']}; "
        f"UPDATE questions SET marks_override=NULL WHERE id={first['id']}; "
        "UPDATE exams SET title='Accountancy and Auditing Foundations',pass_percentage=40.00,marks_per_question=2.00 WHERE id=1;")
    status, second_start = request("POST", "/exams/1/start", {})
    second_id = second_start["attempt"]["id"]
    check(status == 201 and second_start["attempt"]["attempt_number"] == 2, "configured second attempt is permitted")
    second_snapshot = snapshot(second_id)
    save(second_id, 1, [choice(question) for question in second_snapshot["questions"][:5]])
    second_result = request("POST", f"/attempts/{second_id}/submit", {})[1]
    check(second_result["score"] == "10.00" and second_result["passed"], "score above pass threshold passes")
    check(request("POST", "/exams/1/start", {})[0] == 409, "total attempt limit enforced after submission")
    check(request("GET", "/exams/1")[1]["exam"]["availability"] == "exhausted", "catalog reports exhausted attempts")
    check(request("GET", "/my-results?per_page=1")[1]["pagination"]["total"] == 2, "own results paginate terminal attempts")
    check(request("GET", "/my-results?passed=true")[1]["pagination"]["total"] == 1, "own results filter pass/fail")
    check(request("GET", "/my-results?subject=Auditing&exam_id=1")[1]["pagination"]["total"] == 2, "results filter immutable snapshot subjects")
    check(request("GET", "/my-results?subject=Banking")[1]["pagination"]["total"] == 0, "unrelated subject results excluded")
    check(request("GET", "/my-results?passed=maybe")[0] == 422, "invalid results filter rejected")
    stats = request("GET", "/my-stats")[1]
    check(stats["completed_attempts"] == 2 and stats["passed_attempts"] == 1 and stats["pass_rate"] == "50.00", "student performance summary counts terminal outcomes")
    check(request("GET", "/my-results", actor=other_token)[1]["pagination"]["total"] == 0, "results are scoped to current Student")

    def clone_exam(exam_id):
        offset = exam_id * 100
        sql(f"INSERT INTO exams (id,title,description,instructions,starts_at,ends_at,duration_minutes,attempt_limit,status,negative_marking_enabled,negative_marks) "
            f"VALUES ({exam_id},'Fixture {exam_id}','Test','Test',DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 1 DAY),30,5,'published',1,0.50); "
            f"INSERT INTO questions (id,exam_id,subject,difficulty,prompt,explanation,position) "
            f"SELECT id+{offset},{exam_id},subject,difficulty,prompt,explanation,position FROM questions WHERE exam_id=1; "
            f"INSERT INTO options (id,question_id,option_text,position,is_correct) "
            f"SELECT o.id+{exam_id * 1000},o.question_id+{offset},o.option_text,o.position,o.is_correct FROM options o JOIN questions q ON q.id=o.question_id WHERE q.exam_id=1;")

    for exam_id in range(10, 16):
        clone_exam(exam_id)
    sql("UPDATE exams SET duration_minutes=480,ends_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 2 MINUTE) WHERE id=10;")
    windowed = request("POST", "/exams/10/start", {})[1]["attempt"]
    check(windowed["deadline_at"] == request("GET", "/exams/10")[1]["exam"]["ends_at"], "deadline is capped by exam closing time")
    sql("UPDATE exams SET duration_minutes=480 WHERE id=11;")
    long_exam = request("POST", "/exams/11/start", {})[1]
    check(long_exam["session"]["expires_in"] >= 29700, "long exam receives a bounded session covering its full duration")
    grace = request("POST", "/exams/12/start", {})[1]["attempt"]
    grace_id = grace["id"]
    sql(f"UPDATE attempts SET started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 MINUTE),deadline_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND),answer_grace_seconds=30 WHERE id={grace_id};")
    grace_question = snapshot(grace_id)["questions"][0]
    check(save(grace_id, 1, [choice(grace_question)])[0] == 200, "bounded answer transport grace is accepted")
    sql(f"UPDATE attempts SET deadline_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id={grace_id};")
    check(save(grace_id, 2, [choice(grace_question, correct=False)])[0] == 409, "answer after deadline plus grace is rejected")
    check(sql(f"SELECT status FROM attempts WHERE id={grace_id};") == "expired", "late-answer rejection commits expiry finalization")
    expired_result = request("GET", f"/attempts/{grace_id}/result")[1]
    check(expired_result["score"] == "2.00" and expired_result["status"] == "expired", "expiry grades only previously committed answers")
    check(request("POST", f"/attempts/{grace_id}/submit", {})[1]["submitted_at"] == expired_result["submitted_at"], "timeout submission replay preserves finalization")
    zero_floor = request("POST", "/exams/13/start", {})[1]["attempt"]
    floor_id = zero_floor["id"]
    save(floor_id, 1, [choice(question, correct=False) for question in snapshot(floor_id)["questions"]])
    floor_result = request("POST", f"/attempts/{floor_id}/submit", {})[1]
    check(floor_result["score"] == "0.00" and floor_result["raw_score"] == "-6.00", "negative total floors once at zero")
    sql("UPDATE exams SET negative_marking_enabled=0,negative_marks=0.00 WHERE id=14; UPDATE questions SET negative_marks_override=1.00 WHERE exam_id=14;")
    no_penalty = request("POST", "/exams/14/start", {})[1]["attempt"]
    np_id = no_penalty["id"]
    check(all(question["negative_marks"] == "0.00" for question in snapshot(np_id)["questions"]), "disabled negative marking overrides question penalties")
    save(np_id, 1, [choice(question, correct=False) for question in snapshot(np_id)["questions"]])
    check(request("POST", f"/attempts/{np_id}/submit", {})[1]["raw_score"] == "0.00", "wrong answers deduct nothing when negative marking is disabled")
    active = request("POST", "/exams/15/start", {})[1]["attempt"]
    sql("UPDATE exams SET is_active=0,status='archived',deleted_at=UTC_TIMESTAMP(6) WHERE id=15;")
    check(request("GET", "/exams/15")[0] == 404, "archived exams disappear from discovery")
    check(request("GET", f"/attempts/{active['id']}")[0] == 200, "existing attempt remains resumable after archival")
    check(request("POST", "/exams/15/start", {})[1]["attempt"]["id"] == active["id"], "start can resume own active archived exam")
    check(request("POST", "/exams/15/start", {}, other_token)[0] == 404, "archival blocks new Students from starting")

    # Actual independent PHP processes test row locking rather than the serial dev server.
    def worker(payload):
        process = subprocess.run([php, "tests/attempt-worker.php"], cwd=BACKEND, env=environment,
                                 input=json.dumps(payload), capture_output=True, text=True, timeout=25)
        if process.returncode != 0:
            raise AssertionError("Concurrent PHP worker failed: " + process.stderr[:300])
        return json.loads(process.stdout)

    def concurrent(payloads):
        with ThreadPoolExecutor(max_workers=len(payloads)) as pool:
            return list(pool.map(worker, payloads))

    clone_exam(20)
    started_workers = concurrent([{"operation": "start", "user_id": user_id, "exam_id": 20}] * 2)
    ids = [item["data"]["attempt"]["id"] for item in started_workers]
    check(all(item["status"] == 200 for item in started_workers) and ids[0] == ids[1], "concurrent starts return one shared active attempt")
    check(sql(f"SELECT COUNT(*) FROM attempts WHERE user_id={user_id} AND exam_id=20;") == "1", "concurrent starts insert exactly one attempt")
    race_id = ids[0]
    race_questions = snapshot(race_id)["questions"]
    saves = concurrent([{"operation": "answer", "user_id": user_id, "attempt_id": race_id, "revision": 1,
                         "answers": [choice(race_questions[0], correct=correct)]} for correct in [True, False]])
    check(sorted(item["status"] for item in saves) == [200, 409], "conflicting concurrent saves cannot share a revision")
    submits = concurrent([{"operation": "submit", "user_id": user_id, "attempt_id": race_id}] * 2)
    check(all(item["status"] == 200 for item in submits) and submits[0]["data"] == submits[1]["data"] | {"server_now": submits[0]["data"]["server_now"]}, "concurrent submissions share immutable grade and timestamp")
    check(sql(f"SELECT COUNT(*) FROM audit_logs WHERE entity_type='attempt' AND entity_id={race_id} AND action='attempt.submitted';") == "1", "concurrent finalization produces one audit event")
    clone_exam(21)
    save_submit_id = request("POST", "/exams/21/start", {})[1]["attempt"]["id"]
    save_submit_question = snapshot(save_submit_id)["questions"][0]
    save_submit_race = concurrent([
        {"operation": "answer", "user_id": user_id, "attempt_id": save_submit_id, "revision": 1,
         "answers": [choice(save_submit_question)]},
        {"operation": "submit", "user_id": user_id, "attempt_id": save_submit_id},
    ])
    winning_save = save_submit_race[0]["status"] == 200
    check(save_submit_race[0]["status"] in [200, 409] and save_submit_race[1]["status"] == 200
          and save_submit_race[1]["data"]["score"] == ("2.00" if winning_save else "0.00"),
          "racing save/submission grades exactly the transaction that committed first")
    cron_target = request("POST", "/exams/20/start", {})[1]["attempt"]["id"]
    sql(f"UPDATE attempts SET started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 10 MINUTE),deadline_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id={cron_target};")
    racers = concurrent([{"operation": "expire"}, {"operation": "submit", "user_id": user_id, "attempt_id": cron_target}])
    check(all(item["status"] == 200 for item in racers) and sql(f"SELECT status FROM attempts WHERE id={cron_target};") == "expired", "cron and Student submission race finalizes without deadlock")
    check(sql(f"SELECT COUNT(*) FROM audit_logs WHERE entity_type='attempt' AND entity_id={cron_target} AND action='attempt.expired';") == "1", "racing expiry is audited exactly once")
    cli_target = request("POST", "/exams/20/start", {})[1]["attempt"]["id"]
    sql(f"UPDATE attempts SET started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 10 MINUTE),deadline_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id={cli_target};")
    cron = subprocess.run([php, "bin/finalize-expired-attempts.php", "100"], cwd=BACKEND, env=environment, capture_output=True, text=True, timeout=15)
    check(cron.returncode == 0 and sql(f"SELECT status FROM attempts WHERE id={cli_target};") == "expired", "CLI finalizes unattended expired attempts")
    check(subprocess.run([php, "bin/finalize-expired-attempts.php", "0"], cwd=BACKEND, env=environment, capture_output=True, timeout=15).returncode == 1, "CLI rejects an invalid finalization batch size")
    lazy_target = request("POST", "/exams/20/start", {})[1]["attempt"]["id"]
    sql(f"UPDATE attempts SET started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 10 MINUTE),deadline_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id={lazy_target};")
    request("GET", "/my-results")
    check(sql(f"SELECT status FROM attempts WHERE id={lazy_target};") == "expired", "results access lazily finalizes own expired attempts")
    sql("UPDATE exams SET attempt_limit=4 WHERE id=20;")
    check(request("POST", "/exams/20/start", {})[0] == 409, "expired attempts count toward the total limit")
    check(request("POST", "/exams/20/start", {"started_at": "2099-01-01"})[0] == 422, "client cannot choose stored start time")
    # A valid Admin JWT must still fail the Student-only middleware.
    admin_id = int(sql("SELECT id FROM users WHERE email='admin@example.test';"))
    # Reuse the application's signing service for a test-only Admin session, without changing its password.
    encoded = subprocess.run([php, "-r", "$a=require 'bootstrap.php';echo $a->tokens->issue($a->users->byId((int)getenv('TEST_ADMIN_ID')))['access_token'];"],
                             cwd=BACKEND, env=environment | {"TEST_ADMIN_ID": str(admin_id)}, capture_output=True, text=True, timeout=10)
    check(encoded.returncode == 0 and request("GET", "/exams", actor=encoded.stdout)[0] == 403, "Admin cannot use Student-only attempt APIs")
    clone_exam(30)
    sql("UPDATE exams SET ends_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id=30;")
    check(request("POST", "/exams/30/start", {})[0] == 409, "closed exam rejects a new start")
    clone_exam(31)
    sql("DELETE FROM options WHERE question_id=3101 AND position=1;")
    check(request("POST", "/exams/31/start", {})[0] == 409
          and sql("SELECT COUNT(*) FROM attempts WHERE exam_id=31;") == "0", "incomplete exam cannot create an attempt")
    clone_exam(32)
    sql("UPDATE questions SET marks_override=0.25 WHERE exam_id=32;")
    check(request("POST", "/exams/32/start", {})[0] == 409, "inherited penalty cannot exceed question marks")
    clone_exam(33)
    sql("UPDATE exams SET attempt_limit=1 WHERE id=33;")
    final_slot = request("POST", "/exams/33/start", {})[1]["attempt"]["id"]
    sql(f"UPDATE attempts SET started_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 10 MINUTE),deadline_at=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 MINUTE) WHERE id={final_slot};")
    check(request("POST", "/exams/33/start", {})[0] == 409
          and sql(f"SELECT status FROM attempts WHERE id={final_slot};") == "expired",
          "failed restart still commits expiration of the prior active attempt")

    check(call("GET", "/leaderboard")[0] == 401, "leaderboard requires sign-in")
    check(request("GET", "/leaderboard", actor=encoded.stdout)[0] == 403, "leaderboard is Student-only")
    check(request("GET", "/leaderboard?per_page=21")[0] == 422, "leaderboard page size is bounded")
    board = request("GET", "/leaderboard")[1]
    check(board["items"] == [] and board["your_rank"] is None and not board["opted_in"], "existing and new students default to private")
    for invalid in ["true", 1, None, [], {}]:
        check(request("PATCH", "/auth/me", {"leaderboard_opt_in": invalid})[0] == 422, "consent requires an explicit JSON boolean")
    check(request("PATCH", "/auth/me", {"leaderboard_opt_in": True})[1]["user"]["leaderboard_opt_in"], "student can explicitly opt in")
    check(request("GET", "/auth/me")[1]["user"]["leaderboard_opt_in"], "consent persists on profile reload")
    board = request("GET", "/leaderboard")[1]
    row = board["items"][0]
    check(board["your_rank"] == 1 and row["is_you"] and board["pagination"]["total"] == 1, "opted-in student with final results joins ranking")
    check(set(row) == {"rank", "display_name", "attempts", "average_percentage", "best_percentage", "is_you"}, "public ranking exposes no email, ID or academic answers")
    expected_average = sql(f"SELECT CAST(ROUND(AVG(percentage),2) AS DECIMAL(5,2)) FROM attempts WHERE user_id={user_id} AND status IN ('submitted','expired');")
    check(row["average_percentage"] == expected_average, "ranking uses completed and timed-out attempts only")
    check(request("GET", "/leaderboard?page=2&per_page=1")[1]["items"] == [], "leaderboard honors server pagination")
    sql(f"UPDATE users SET is_active=0 WHERE id={user_id};")
    check(request("GET", "/leaderboard", actor=other_token)[1]["items"] == [], "inactive consenting students are hidden")
    sql(f"UPDATE users SET is_active=1 WHERE id={user_id};")
    check(not request("PATCH", "/auth/me", {"leaderboard_opt_in": False})[1]["user"]["leaderboard_opt_in"], "student can withdraw consent")
    check(request("GET", "/leaderboard", actor=other_token)[1]["items"] == [], "withdrawal removes ranking immediately for other viewers")
