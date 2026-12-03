"""Import and exercise schema constraints in a NEW disposable MySQL database.

Standard library only; requires a MySQL 8.0.16+ CLI/server and CREATE privileges.
Never drops tables/databases or disables constraints. All test fixtures roll back.
Credentials: mysql_config_editor --login-path, or MYSQL_PWD in the environment.
The script will not accept a database that already contains any tables.
"""

import argparse
import re
import subprocess
from pathlib import Path

from build_database import render


ROOT = Path(__file__).resolve().parent


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mysql", default="mysql", help="Path to mysql executable")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=3306)
    parser.add_argument("--user", default="root")
    parser.add_argument("--login-path", help="Optional mysql_config_editor login path")
    parser.add_argument("--database", required=True, help="New disposable database name")
    args = parser.parse_args()
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9_]{0,63}", args.database):
        parser.error("Use a database name beginning with a letter and containing letters, numbers, or underscores")
    cli = [args.mysql]
    if args.login_path:
        cli.append(f"--login-path={args.login_path}")
    cli.extend([
        "--protocol=TCP", f"--host={args.host}", f"--port={args.port}", f"--user={args.user}",
        "--default-character-set=utf8mb4", "--batch", "--skip-column-names", "--connect-timeout=5",
    ])

    def run(sql: str, database: bool = True, error_code: int | None = None) -> str:
        command = cli + ([f"--database={args.database}"] if database else [])
        result = subprocess.run(command, input=sql, encoding="utf-8", capture_output=True, check=False)
        if error_code is not None:
            if result.returncode == 0 or f"ERROR {error_code} " not in result.stderr:
                raise AssertionError(f"Expected MySQL error {error_code}; got {result.stderr or result.stdout}")
        elif result.returncode != 0:
            raise AssertionError(result.stderr)
        return result.stdout.strip()

    version = run("SELECT VERSION();", database=False)
    version_match = re.match(r"(\d+)\.(\d+)\.(\d+)", version)
    if "mariadb" in version.lower() or version_match is None or tuple(map(int, version_match.groups())) < (8, 0, 16):
        raise SystemExit(f"MySQL >= 8.0.16 required; connected server is {version}")
    existing = run(
        f"SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = '{args.database}';",
        database=False,
    )
    if existing != "0":
        raise SystemExit("Refusing to import: the target database already contains tables. Choose a NEW test database.")
    run(f"CREATE DATABASE IF NOT EXISTS `{args.database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;", database=False)
    sql = (ROOT / "database.sql").read_text(encoding="utf-8")
    assert sql == render(), "database.sql is stale; rebuild before checking"
    run(sql)
    count = 0

    def check(label: str, condition: bool) -> None:
        nonlocal count
        if not condition:
            raise AssertionError(label)
        count += 1
        print(f"PASS {count:02d}: {label}", flush=True)

    check(f"clean import on MySQL {version}", True)
    check("10 InnoDB tables", run("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE() AND engine = 'InnoDB';") == "10")
    check("3 exams, 36 questions, 144 options, no login accounts", run("SELECT (SELECT COUNT(*) FROM exams), (SELECT COUNT(*) FROM questions), (SELECT COUNT(*) FROM options), (SELECT COUNT(*) FROM users);") == "3\t36\t144\t0")
    check("12 questions per exam", run("SELECT COUNT(*) FROM (SELECT exam_id FROM questions GROUP BY exam_id HAVING COUNT(*) <> 12) AS invalid;") == "0")
    check("6 questions per subject", run("SELECT COUNT(*) FROM (SELECT subject FROM questions GROUP BY subject HAVING COUNT(*) = 6) AS valid;") == "6")
    check("four options and exactly one correct per question", run("SELECT COUNT(*) FROM (SELECT q.id FROM questions q LEFT JOIN options o ON o.question_id = q.id GROUP BY q.id HAVING COUNT(o.id) <> 4 OR SUM(o.is_correct) <> 1) AS invalid;") == "0")
    check("easy, medium, hard questions represented", run("SELECT COUNT(DISTINCT difficulty) FROM questions;") == "3")
    check("timestamps on all tables", run("SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND column_name IN ('created_at', 'updated_at');") == "20")
    check("two available exams and one upcoming", run("SELECT SUM(starts_at <= UTC_TIMESTAMP(6) AND ends_at > UTC_TIMESTAMP(6)), SUM(starts_at > UTC_TIMESTAMP(6)) FROM exams;") == "2\t1")
    check("read-only verification queries execute", bool(run((ROOT / "verify.sql").read_text(encoding="utf-8"))))

    # Each invocation is a separate connection. Successful cases explicitly ROLLBACK;
    # failures disconnect with an open transaction, which InnoDB also rolls back.
    fixture = """
SET SESSION time_zone = '+00:00';
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';
START TRANSACTION;
INSERT INTO users (id, name, email, password_hash) VALUES (900001, 'Constraint fixture', 'fixture@example.invalid', 'not-a-login-hash');
SET @snapshot = JSON_OBJECT('version', 1, 'exam', JSON_OBJECT('id', 1, 'pass_percentage', '40.00'),
    'questions', JSON_ARRAY(JSON_OBJECT('id', 1, 'options', JSON_ARRAY(JSON_OBJECT('id', 1), JSON_OBJECT('id', 2)))));
INSERT INTO attempts (id, user_id, exam_id, attempt_number, started_at, deadline_at, snapshot, max_score)
VALUES (900001, 900001, 1, 1, UTC_TIMESTAMP(6), DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 30 MINUTE), @snapshot, 24.00);
"""

    def rejects(label: str, statement: str, error_code: int) -> None:
        run(fixture + statement + "\nROLLBACK;", error_code=error_code)
        check(label, True)

    def accepts(label: str, statement: str) -> None:
        run(fixture + statement + "\nROLLBACK;")
        check(label, True)

    rejects("case-insensitive duplicate email rejected", "INSERT INTO users (name,email,password_hash) VALUES ('Duplicate','FIXTURE@example.invalid','invalid');", 1062)
    rejects("orphan question rejected", "INSERT INTO questions (exam_id,subject,prompt,explanation,position) VALUES (999999,'Banking','Question','Reason',1);", 1452)
    rejects("zero duration rejected", "UPDATE exams SET duration_minutes = 0 WHERE id = 1;", 3819)
    rejects("invalid schedule rejected", "UPDATE exams SET ends_at = starts_at WHERE id = 1;", 3819)
    rejects("invalid pass threshold rejected", "UPDATE exams SET pass_percentage = 100.01 WHERE id = 1;", 3819)
    rejects("negative marking above marks rejected", "UPDATE exams SET negative_marks = 2.01 WHERE id = 1;", 3819)
    rejects("disabled negative marking requires zero default penalty", "UPDATE exams SET negative_marking_enabled = 0 WHERE id = 1;", 3819)
    rejects("zero attempt limit rejected", "UPDATE exams SET attempt_limit = 0 WHERE id = 1;", 3819)
    rejects("unknown subject rejected", "UPDATE questions SET subject = 'Physics' WHERE id = 1;", 1265)
    rejects("fifth option rejected", "INSERT INTO options (question_id,option_text,position) VALUES (1,'Extra',5);", 3819)
    rejects("multiple correct options rejected", "UPDATE options SET is_correct = 1 WHERE question_id = 1 AND position = 1;", 1062)
    rejects("duplicate option position rejected", "INSERT INTO options (question_id,option_text,position) VALUES (1,'Duplicate',1);", 1062)
    rejects("second active attempt rejected", "INSERT INTO attempts (user_id,exam_id,attempt_number,started_at,deadline_at,snapshot,max_score) SELECT user_id,exam_id,2,started_at,deadline_at,snapshot,max_score FROM attempts WHERE id = 900001;", 1062)
    rejects("invalid deadline rejected", "UPDATE attempts SET deadline_at = started_at WHERE id = 900001;", 3819)
    rejects("missing snapshot fields rejected", "UPDATE attempts SET snapshot = JSON_OBJECT() WHERE id = 900001;", 3819)
    rejects("empty snapshot questions rejected", "UPDATE attempts SET snapshot = JSON_OBJECT('version',1,'exam',JSON_OBJECT(),'questions',JSON_ARRAY()) WHERE id = 900001;", 3819)
    rejects("grade on active attempt rejected", "UPDATE attempts SET score = 10.00 WHERE id = 900001;", 3819)
    rejects("terminal attempt without grade rejected", "UPDATE attempts SET status = 'submitted', submitted_at = UTC_TIMESTAMP(6) WHERE id = 900001;", 3819)
    rejects("score exceeding maximum rejected", "UPDATE attempts SET status='submitted',submitted_at=UTC_TIMESTAMP(6),score=25.00,percentage=100.00,passed=1 WHERE id=900001;", 3819)
    rejects("negative final score rejected", "UPDATE attempts SET status='submitted',submitted_at=UTC_TIMESTAMP(6),score=-0.50,percentage=0.00,passed=0 WHERE id=900001;", 3819)
    rejects("referenced student deletion restricted", "DELETE FROM users WHERE id=900001;", 1451)
    rejects("referenced exam deletion restricted", "DELETE FROM exams WHERE id=1;", 1451)
    rejects("duplicate answer rejected", "INSERT INTO attempt_answers (attempt_id,question_id) VALUES (900001,1),(900001,1);", 1062)
    rejects("unanswered question cannot earn marks", "INSERT INTO attempt_answers (attempt_id,question_id,is_correct,awarded_marks) VALUES (900001,1,1,2.00);", 3819)
    rejects("partial answer grade rejected", "INSERT INTO attempt_answers (attempt_id,question_id,is_correct) VALUES (900001,1,1);", 3819)
    rejects("historical question deletion restricted", "INSERT INTO attempt_answers (attempt_id,question_id) VALUES (900001,1); DELETE FROM questions WHERE id=1;", 1451)
    rejects("duplicate integrity event rejected", "INSERT INTO attempt_events (attempt_id,client_event_id,event_type) VALUES (900001,'11111111-1111-4111-8111-111111111111','tab_hidden'),(900001,'11111111-1111-4111-8111-111111111111','tab_hidden');", 1062)
    rejects("expired reset token at creation rejected", "INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES (900001,REPEAT('a',64),DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 SECOND));", 3819)

    finish = "UPDATE attempts SET status='submitted',submitted_at=UTC_TIMESTAMP(6),score=18.00,percentage=75.00,passed=1 WHERE id=900001;"
    accepts("finalization releases active slot for another attempt", finish + "INSERT INTO attempts (user_id,exam_id,attempt_number,started_at,deadline_at,snapshot,max_score) SELECT user_id,exam_id,2,started_at,deadline_at,snapshot,max_score FROM attempts WHERE id=900001;")
    accepts("multiple terminal attempts coexist", finish + "INSERT INTO attempts (user_id,exam_id,attempt_number,status,started_at,deadline_at,snapshot,max_score,submitted_at,score,percentage,passed) SELECT user_id,exam_id,2,status,started_at,deadline_at,snapshot,max_score,submitted_at,score,percentage,passed FROM attempts WHERE id=900001;")
    accepts("negative question marks are allowed before total-score floor", "INSERT INTO attempt_answers (attempt_id,question_id,selected_option_id,is_correct,awarded_marks) VALUES (900001,1,1,0,-0.50);")
    accepts("replaced live option ID can remain in historical answer", "INSERT INTO attempt_answers (attempt_id,question_id,selected_option_id) VALUES (900001,1,2); DELETE FROM options WHERE id=2;")

    cascade = """
INSERT INTO attempt_answers (attempt_id,question_id) VALUES (900001,1);
INSERT INTO attempt_events (attempt_id,client_event_id,event_type) VALUES (900001,'22222222-2222-4222-8222-222222222222','tab_hidden');
DELETE FROM attempts WHERE id=900001;
SELECT (SELECT COUNT(*) FROM attempt_answers WHERE attempt_id=900001), (SELECT COUNT(*) FROM attempt_events WHERE attempt_id=900001);
ROLLBACK;
"""
    check("attempt retention purge cascades answers and events", run(fixture + cascade) == "0\t0")
    audit = """
INSERT INTO users (id,name,email,password_hash) VALUES (900002,'Audit fixture','audit@example.invalid','invalid');
INSERT INTO audit_logs (actor_id,action,request_id) VALUES (900002,'student.deactivated','test-request');
INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) VALUES (900002,REPEAT('b',64),DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 15 MINUTE));
DELETE FROM users WHERE id=900002;
SELECT (SELECT COUNT(*) FROM audit_logs WHERE request_id='test-request' AND actor_id IS NULL), (SELECT COUNT(*) FROM password_reset_tokens WHERE user_id=900002);
ROLLBACK;
"""
    check("account purge preserves anonymous audit and removes reset tokens", run(fixture + audit) == "1\t0")
    check("all test fixtures rolled back", run("SELECT (SELECT COUNT(*) FROM users), (SELECT COUNT(*) FROM attempts), (SELECT COUNT(*) FROM attempt_answers), (SELECT COUNT(*) FROM attempt_events), (SELECT COUNT(*) FROM audit_logs), (SELECT COUNT(*) FROM password_reset_tokens);") == "0\t0\t0\t0\t0\t0")
    print(f"\n{count} checks passed. Seeded database retained: {args.database}. No test fixtures retained.")


if __name__ == "__main__":
    main()
