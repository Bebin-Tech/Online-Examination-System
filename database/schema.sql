-- Online Examination System | Schema version 1
-- MySQL >= 8.0.16, InnoDB. Import into a NEW, EMPTY database selected by the client.
-- No DROP statements, no database name, no accounts, no global configuration changes.
-- DDL commits implicitly in MySQL: do not treat this entire file as transactional.
SET NAMES utf8mb4 COLLATE utf8mb4_0900_ai_ci;
SET SESSION time_zone = '+00:00';
SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION';

CREATE TABLE users (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(254) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('student', 'admin') NOT NULL DEFAULT 'student',
    is_active TINYINT UNSIGNED NOT NULL DEFAULT 1,
    leaderboard_opt_in TINYINT UNSIGNED NOT NULL DEFAULT 0,
    token_version INT UNSIGNED NOT NULL DEFAULT 0,
    last_login_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_role_active (role, is_active, id),
    CONSTRAINT chk_users_name CHECK (CHAR_LENGTH(TRIM(name)) > 0),
    CONSTRAINT chk_users_email CHECK (CHAR_LENGTH(TRIM(email)) > 3),
    CONSTRAINT chk_users_active CHECK (is_active IN (0, 1)),
    CONSTRAINT chk_users_leaderboard CHECK (leaderboard_opt_in IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE exams (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    -- NULL means system-seeded; normal API creation requires an authenticated admin.
    created_by BIGINT UNSIGNED NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    instructions TEXT NOT NULL,
    pass_percentage DECIMAL(5,2) NOT NULL DEFAULT 40.00,
    duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 30,
    starts_at DATETIME(6) NOT NULL,
    ends_at DATETIME(6) NOT NULL,
    marks_per_question DECIMAL(7,2) NOT NULL DEFAULT 2.00,
    negative_marking_enabled TINYINT UNSIGNED NOT NULL DEFAULT 0,
    negative_marks DECIMAL(7,2) NOT NULL DEFAULT 0.00,
    attempt_limit SMALLINT UNSIGNED NOT NULL DEFAULT 1,
    shuffle_questions TINYINT UNSIGNED NOT NULL DEFAULT 1,
    shuffle_options TINYINT UNSIGNED NOT NULL DEFAULT 1,
    status ENUM('draft', 'published', 'archived') NOT NULL DEFAULT 'draft',
    is_active TINYINT UNSIGNED NOT NULL DEFAULT 1,
    deleted_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY idx_exams_author (created_by),
    KEY idx_exams_discovery (status, is_active, starts_at, ends_at),
    CONSTRAINT fk_exams_author FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT chk_exams_title CHECK (CHAR_LENGTH(TRIM(title)) > 0),
    CONSTRAINT chk_exams_pass CHECK (pass_percentage BETWEEN 0.00 AND 100.00),
    CONSTRAINT chk_exams_duration CHECK (duration_minutes BETWEEN 1 AND 480),
    CONSTRAINT chk_exams_schedule CHECK (ends_at > starts_at),
    CONSTRAINT chk_exams_marks CHECK (marks_per_question > 0.00),
    CONSTRAINT chk_exams_penalty CHECK (negative_marks BETWEEN 0.00 AND marks_per_question),
    CONSTRAINT chk_exams_negative_enabled CHECK (negative_marking_enabled IN (0, 1)),
    CONSTRAINT chk_exams_disabled_penalty CHECK (negative_marking_enabled = 1 OR negative_marks = 0.00),
    CONSTRAINT chk_exams_attempt_limit CHECK (attempt_limit > 0),
    CONSTRAINT chk_exams_shuffle CHECK (shuffle_questions IN (0, 1) AND shuffle_options IN (0, 1)),
    CONSTRAINT chk_exams_active CHECK (is_active IN (0, 1)),
    CONSTRAINT chk_exams_deleted CHECK (deleted_at IS NULL OR (is_active = 0 AND status = 'archived'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE questions (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    exam_id BIGINT UNSIGNED NOT NULL,
    subject ENUM('Accountancy', 'Economics', 'Business Studies', 'Taxation', 'Auditing', 'Banking') NOT NULL,
    difficulty ENUM('easy', 'medium', 'hard') NOT NULL DEFAULT 'medium',
    prompt TEXT NOT NULL,
    explanation TEXT NOT NULL,
    marks_override DECIMAL(7,2) NULL,
    negative_marks_override DECIMAL(7,2) NULL,
    position SMALLINT UNSIGNED NOT NULL,
    is_active TINYINT UNSIGNED NOT NULL DEFAULT 1,
    deleted_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY idx_questions_exam_filter (exam_id, is_active, subject, difficulty),
    KEY idx_questions_exam_position (exam_id, position, id),
    CONSTRAINT fk_questions_exam FOREIGN KEY (exam_id) REFERENCES exams (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT chk_questions_prompt CHECK (CHAR_LENGTH(TRIM(prompt)) > 0),
    CONSTRAINT chk_questions_marks CHECK (marks_override IS NULL OR marks_override > 0.00),
    CONSTRAINT chk_questions_penalty CHECK (negative_marks_override IS NULL OR negative_marks_override >= 0.00),
    CONSTRAINT chk_questions_explicit_penalty CHECK (marks_override IS NULL OR negative_marks_override IS NULL OR negative_marks_override <= marks_override),
    CONSTRAINT chk_questions_position CHECK (position > 0),
    CONSTRAINT chk_questions_active CHECK (is_active IN (0, 1)),
    CONSTRAINT chk_questions_deleted CHECK (deleted_at IS NULL OR is_active = 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE options (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    question_id BIGINT UNSIGNED NOT NULL,
    option_text VARCHAR(1000) NOT NULL,
    position TINYINT UNSIGNED NOT NULL,
    is_correct TINYINT UNSIGNED NOT NULL DEFAULT 0,
    -- At most one correct option per question; NULL values permit multiple distractors.
    -- VIRTUAL avoids STORED-base-column restrictions on the cascading question FK.
    correct_question_id BIGINT UNSIGNED GENERATED ALWAYS AS (
        CASE WHEN is_correct = 1 THEN question_id ELSE NULL END
    ) VIRTUAL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_options_position (question_id, position),
    UNIQUE KEY uq_options_single_correct (correct_question_id),
    CONSTRAINT fk_options_question FOREIGN KEY (question_id) REFERENCES questions (id) ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT chk_options_text CHECK (CHAR_LENGTH(TRIM(option_text)) > 0),
    CONSTRAINT chk_options_position CHECK (position BETWEEN 1 AND 4),
    CONSTRAINT chk_options_correct CHECK (is_correct IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE attempts (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    exam_id BIGINT UNSIGNED NOT NULL,
    attempt_number SMALLINT UNSIGNED NOT NULL,
    status ENUM('in_progress', 'submitted', 'expired') NOT NULL DEFAULT 'in_progress',
    -- The nullable generated key permits many finished attempts but only one active one.
    active_user_id BIGINT UNSIGNED GENERATED ALWAYS AS (
        CASE WHEN status = 'in_progress' THEN user_id ELSE NULL END
    ) STORED,
    started_at DATETIME(6) NOT NULL,
    deadline_at DATETIME(6) NOT NULL,
    answer_grace_seconds TINYINT UNSIGNED NOT NULL DEFAULT 5,
    submitted_at DATETIME(6) NULL,
    -- Private grading data and fixed question/option order; never return this JSON raw.
    snapshot JSON NOT NULL,
    answer_revision INT UNSIGNED NOT NULL DEFAULT 0,
    score DECIMAL(10,2) NULL,
    max_score DECIMAL(10,2) NOT NULL,
    percentage DECIMAL(5,2) NULL,
    passed TINYINT UNSIGNED NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_attempts_number (exam_id, user_id, attempt_number),
    UNIQUE KEY uq_attempts_one_active (exam_id, active_user_id),
    KEY idx_attempts_user_history (user_id, created_at, id),
    KEY idx_attempts_exam_results (exam_id, status, submitted_at),
    KEY idx_attempts_expiry (status, deadline_at),
    CONSTRAINT fk_attempts_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT fk_attempts_exam FOREIGN KEY (exam_id) REFERENCES exams (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT chk_attempts_number CHECK (attempt_number > 0),
    CONSTRAINT chk_attempts_deadline CHECK (deadline_at > started_at),
    CONSTRAINT chk_attempts_grace CHECK (answer_grace_seconds <= 30),
    CONSTRAINT chk_attempts_max_score CHECK (max_score > 0.00),
    CONSTRAINT chk_attempts_snapshot CHECK (
        JSON_TYPE(snapshot) = 'OBJECT'
        AND JSON_CONTAINS_PATH(snapshot, 'all', '$.version', '$.exam', '$.questions') = 1
        AND JSON_TYPE(JSON_EXTRACT(snapshot, '$.questions')) = 'ARRAY'
        AND JSON_LENGTH(JSON_EXTRACT(snapshot, '$.questions')) > 0
    ),
    CONSTRAINT chk_attempts_result_state CHECK (
        (status = 'in_progress' AND submitted_at IS NULL AND score IS NULL AND percentage IS NULL AND passed IS NULL)
        OR
        (status IN ('submitted', 'expired') AND submitted_at IS NOT NULL AND submitted_at >= started_at
            AND score IS NOT NULL AND score BETWEEN 0.00 AND max_score
            AND percentage IS NOT NULL AND percentage BETWEEN 0.00 AND 100.00
            AND passed IS NOT NULL AND passed IN (0, 1))
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE attempt_answers (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    attempt_id BIGINT UNSIGNED NOT NULL,
    question_id BIGINT UNSIGNED NOT NULL,
    -- References the option ID inside snapshot, not mutable live options.
    selected_option_id BIGINT UNSIGNED NULL,
    marked_for_review TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_correct TINYINT UNSIGNED NULL,
    awarded_marks DECIMAL(10,2) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_attempt_answers_question (attempt_id, question_id),
    KEY idx_attempt_answers_question (question_id),
    CONSTRAINT fk_attempt_answers_attempt FOREIGN KEY (attempt_id) REFERENCES attempts (id) ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT fk_attempt_answers_question FOREIGN KEY (question_id) REFERENCES questions (id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT chk_attempt_answers_review CHECK (marked_for_review IN (0, 1)),
    CONSTRAINT chk_attempt_answers_correct CHECK (is_correct IS NULL OR is_correct IN (0, 1)),
    CONSTRAINT chk_attempt_answers_grading_pair CHECK (
        (is_correct IS NULL AND awarded_marks IS NULL)
        OR (is_correct IS NOT NULL AND awarded_marks IS NOT NULL)
    ),
    CONSTRAINT chk_attempt_answers_unanswered CHECK (
        selected_option_id IS NOT NULL OR is_correct IS NULL OR (is_correct = 0 AND awarded_marks = 0.00)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE audit_logs (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    actor_id BIGINT UNSIGNED NULL,
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(60) NULL,
    entity_id BIGINT UNSIGNED NULL,
    metadata JSON NULL,
    request_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    ip_address VARBINARY(16) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    KEY idx_audit_actor_date (actor_id, created_at),
    KEY idx_audit_entity (entity_type, entity_id, created_at),
    KEY idx_audit_created (created_at),
    CONSTRAINT fk_audit_actor FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE RESTRICT,
    CONSTRAINT chk_audit_action CHECK (CHAR_LENGTH(TRIM(action)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE password_reset_tokens (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id BIGINT UNSIGNED NOT NULL,
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at DATETIME(6) NOT NULL,
    used_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_password_reset_hash (token_hash),
    KEY idx_password_reset_user (user_id, used_at, expires_at),
    KEY idx_password_reset_expiry (expires_at),
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT chk_password_reset_expiry CHECK (expires_at > created_at),
    CONSTRAINT chk_password_reset_used CHECK (used_at IS NULL OR used_at >= created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE auth_rate_limits (
    bucket_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    failures INT UNSIGNED NOT NULL DEFAULT 0,
    window_started_at DATETIME(6) NOT NULL,
    blocked_until DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    PRIMARY KEY (bucket_key),
    KEY idx_auth_rate_blocked (blocked_until),
    KEY idx_auth_rate_cleanup (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE attempt_events (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    attempt_id BIGINT UNSIGNED NOT NULL,
    client_event_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    event_type ENUM('tab_hidden', 'fullscreen_exit', 'copy_blocked', 'paste_blocked', 'context_menu_blocked') NOT NULL,
    -- Server receipt time; client timestamps are untrusted and not used for enforcement.
    occurred_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    PRIMARY KEY (id),
    UNIQUE KEY uq_attempt_events_client (attempt_id, client_event_id),
    KEY idx_attempt_events_type (attempt_id, event_type, occurred_at),
    CONSTRAINT fk_attempt_events_attempt FOREIGN KEY (attempt_id) REFERENCES attempts (id) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
