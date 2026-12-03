<?php

declare(strict_types=1);

namespace App\Models;

use App\Config\Database;

final class Exam
{
    public function __construct(private readonly Database $database)
    {
    }

    public function byId(int $id, bool $lock = false): ?array
    {
        $statement = $this->database->pdo()->prepare('SELECT * FROM exams WHERE id = ?' . ($lock ? ' FOR UPDATE' : ''));
        $statement->execute([$id]);
        return $statement->fetch() ?: null;
    }

    public function questions(int $examId): array
    {
        $statement = $this->database->pdo()->prepare(
            'SELECT id, subject, difficulty, prompt, explanation, marks_override, negative_marks_override '
            . 'FROM questions WHERE exam_id = ? AND is_active = 1 AND deleted_at IS NULL ORDER BY position, id'
        );
        $statement->execute([$examId]);
        $questions = $statement->fetchAll();
        $options = $this->database->pdo()->prepare(
            'SELECT o.id, o.question_id, o.option_text, o.is_correct FROM options o '
            . 'JOIN questions q ON q.id = o.question_id WHERE q.exam_id = ? '
            . 'AND q.is_active = 1 AND q.deleted_at IS NULL ORDER BY o.position, o.id'
        );
        $options->execute([$examId]);
        $grouped = [];
        foreach ($options->fetchAll() as $option) {
            $grouped[$option['question_id']][] = $option;
        }
        foreach ($questions as &$question) {
            $question['options'] = $grouped[$question['id']] ?? [];
        }
        unset($question);
        return $questions;
    }

    public function catalog(int $userId, string $now): array
    {
        $sql = 'SELECT catalog.*, CASE WHEN active_attempt_id IS NOT NULL THEN \'in_progress\' '
            . 'WHEN starts_at > ? THEN \'upcoming\' WHEN ends_at <= ? THEN \'expired\' '
            . 'WHEN attempts_used >= attempt_limit THEN \'exhausted\' ELSE \'available\' END AS availability '
            . 'FROM (SELECT e.id, e.title, e.description, e.instructions, e.duration_minutes, e.pass_percentage, '
            . 'e.starts_at, e.ends_at, e.attempt_limit, e.marks_per_question, e.negative_marking_enabled, '
            . 'e.negative_marks, e.shuffle_questions, e.shuffle_options, '
            . '(SELECT COUNT(*) FROM questions q WHERE q.exam_id=e.id AND q.is_active=1 '
            . 'AND q.deleted_at IS NULL) AS question_count, '
            . '(SELECT COALESCE(SUM(COALESCE(q.marks_override,e.marks_per_question)),0) FROM questions q '
            . 'WHERE q.exam_id=e.id AND q.is_active=1 AND q.deleted_at IS NULL) AS max_score, '
            . '(SELECT COUNT(*) FROM attempts a WHERE a.exam_id=e.id AND a.user_id=?) AS attempts_used, '
            . '(SELECT COUNT(*) FROM attempts a WHERE a.exam_id=e.id AND a.user_id=? '
            . 'AND a.status IN (\'submitted\',\'expired\')) AS completed_attempts, '
            . '(SELECT a.id FROM attempts a WHERE a.exam_id=e.id AND a.user_id=? '
            . 'AND a.status=\'in_progress\' LIMIT 1) AS active_attempt_id '
            . 'FROM exams e WHERE e.status=\'published\' AND e.is_active=1 AND e.deleted_at IS NULL) catalog';
        return [$sql, [$now, $now, $userId, $userId, $userId]];
    }
}
