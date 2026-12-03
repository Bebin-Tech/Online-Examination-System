-- Development only. Move ONLY the three recognized seed exams with NO attempts.
-- Never use this to reschedule live assessments. Existing attempts are left untouched.
SET SESSION time_zone = '+00:00';
SET @demo_anchor = UTC_TIMESTAMP(6);
START TRANSACTION;
UPDATE exams e
SET starts_at = DATE_ADD(@demo_anchor, INTERVAL -1 DAY),
    ends_at = DATE_ADD(@demo_anchor, INTERVAL 30 DAY)
WHERE ((e.id = 1 AND e.title = 'Accountancy and Auditing Foundations')
    OR (e.id = 3 AND e.title = 'Business Studies and Taxation Concepts'))
  AND e.created_by IS NULL AND e.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.exam_id = e.id);
UPDATE exams e
SET starts_at = DATE_ADD(@demo_anchor, INTERVAL 1 DAY),
    ends_at = DATE_ADD(@demo_anchor, INTERVAL 31 DAY)
WHERE e.id = 2 AND e.title = 'Economics and Banking Applications'
  AND e.created_by IS NULL AND e.deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.exam_id = e.id);
COMMIT;
SELECT id, title, starts_at AS starts_at_utc, ends_at AS ends_at_utc FROM exams WHERE id IN (1, 2, 3);
