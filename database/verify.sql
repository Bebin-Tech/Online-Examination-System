-- Read-only verification. Import database.sql first; select the target database.
SET SESSION time_zone = '+00:00';

-- Expected after the demo import: 10 tables, 0 users, 3 exams, 36 questions, 144 options.
SELECT 'tables' AS metric, COUNT(*) AS total FROM information_schema.tables WHERE table_schema = DATABASE()
UNION ALL SELECT 'users', COUNT(*) FROM users
UNION ALL SELECT 'exams', COUNT(*) FROM exams
UNION ALL SELECT 'questions', COUNT(*) FROM questions
UNION ALL SELECT 'options', COUNT(*) FROM options;

SELECT e.id, e.title, COUNT(DISTINCT q.id) AS question_count,
       COUNT(o.id) AS option_count,
       e.starts_at AS starts_at_utc, e.ends_at AS ends_at_utc
FROM exams e
LEFT JOIN questions q ON q.exam_id = e.id AND q.deleted_at IS NULL
LEFT JOIN options o ON o.question_id = q.id
GROUP BY e.id, e.title, e.starts_at, e.ends_at
ORDER BY e.id;

SELECT subject, COUNT(*) AS question_count FROM questions GROUP BY subject ORDER BY subject;

-- All subsequent queries must return ZERO rows for consistent data.
SELECT q.id AS invalid_question_options
FROM questions q LEFT JOIN options o ON o.question_id = q.id
WHERE q.is_active = 1 AND q.deleted_at IS NULL
GROUP BY q.id HAVING COUNT(o.id) <> 4 OR SUM(o.is_correct) <> 1;

-- Penalties inherited from another table cannot be checked by a row CHECK constraint.
SELECT q.id AS invalid_effective_penalty
FROM questions q JOIN exams e ON e.id = q.exam_id
WHERE e.negative_marking_enabled = 1
  AND COALESCE(q.negative_marks_override, e.negative_marks) > COALESCE(q.marks_override, e.marks_per_question);

SELECT e.id AS published_exam_without_questions
FROM exams e
WHERE e.status = 'published' AND e.is_active = 1 AND e.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM questions q WHERE q.exam_id = e.id AND q.is_active = 1 AND q.deleted_at IS NULL);

SELECT a.id AS mismatched_answer_exam
FROM attempt_answers a
JOIN attempts t ON t.id = a.attempt_id JOIN questions q ON q.id = a.question_id
WHERE t.exam_id <> q.exam_id;

-- Snapshot membership is authoritative, including deleted/replaced live option IDs.
SELECT a.id AS answer_not_in_snapshot
FROM attempt_answers a JOIN attempts t ON t.id = a.attempt_id
WHERE NOT EXISTS (
    SELECT 1 FROM JSON_TABLE(t.snapshot, '$.questions[*]' COLUMNS (
        question_id BIGINT UNSIGNED PATH '$.id',
        NESTED PATH '$.options[*]' COLUMNS (option_id BIGINT UNSIGNED PATH '$.id')
    )) AS snapshot_options
    WHERE snapshot_options.question_id = a.question_id
      AND (a.selected_option_id IS NULL OR snapshot_options.option_id = a.selected_option_id)
);

SELECT table_name AS table_without_timestamps
FROM information_schema.tables t WHERE t.table_schema = DATABASE()
  AND EXISTS (
    SELECT required.column_name FROM (
        SELECT 'created_at' AS column_name UNION ALL SELECT 'updated_at'
    ) AS required
    WHERE NOT EXISTS (
        SELECT 1 FROM information_schema.columns c
        WHERE c.table_schema = t.table_schema AND c.table_name = t.table_name
          AND c.column_name = required.column_name
    )
  );
