<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use App\Models\Exam;
use App\Utils\ApiException;
use App\Utils\Clock;
use App\Utils\Query;
use PDO;

final class StudentCatalogService
{
    public function __construct(
        private readonly Database $database,
        private readonly Exam $exams,
        private readonly AttemptService $attempts
    ) {
    }

    public function exams(array $user, array $query, ?int $id = null): array
    {
        $pending = $this->attempts->expireForStudent($user);
        $now = Clock::now($this->database->pdo());
        [$catalog, $bindings] = $this->exams->catalog((int) $user['id'], $now);
        $conditions = [];
        $subject = Query::choice($query, 'subject', Query::SUBJECTS);
        if ($subject !== null) {
            $conditions[] = 'EXISTS (SELECT 1 FROM questions q WHERE q.exam_id=listed.id '
                . 'AND q.is_active=1 AND q.deleted_at IS NULL AND q.subject=?)';
            $bindings[] = $subject;
        }
        $availability = Query::choice($query, 'availability', [
            'available', 'upcoming', 'in_progress', 'expired', 'exhausted',
        ]);
        if ($availability !== null) {
            $conditions[] = 'listed.availability=?';
            $bindings[] = $availability;
        }
        $search = Query::search($query);
        if ($search !== null) {
            $conditions[] = 'listed.title LIKE ? ESCAPE \'=\'';
            $bindings[] = $search;
        }
        if ($id !== null) {
            $conditions[] = 'listed.id=?';
            $bindings[] = $id;
        }
        $sql = ' FROM (' . $catalog . ') listed' . ($conditions ? ' WHERE ' . implode(' AND ', $conditions) : '');
        $statement = $this->database->pdo()->prepare('SELECT COUNT(*)' . $sql);
        $statement->execute($bindings);
        $total = (int) $statement->fetchColumn();
        $page = Query::number($query, 'page', 1, 10000);
        $perPage = Query::number($query, 'per_page', 20, 100);
        $statement = $this->database->pdo()->prepare(
            'SELECT listed.*' . $sql . ' ORDER BY listed.starts_at,listed.id LIMIT ? OFFSET ?'
        );
        $this->bind($statement, $bindings);
        $statement->bindValue(count($bindings) + 1, $id === null ? $perPage : 1, PDO::PARAM_INT);
        $statement->bindValue(count($bindings) + 2, $id === null ? ($page - 1) * $perPage : 0, PDO::PARAM_INT);
        $statement->execute();
        $items = array_map([$this, 'publicExam'], $statement->fetchAll());
        // One bounded query for the page; return only public subjects, never question/answer data.
        if ($items !== []) {
            $ids = array_column($items, 'id');
            $subjects = $this->database->pdo()->prepare(
                'SELECT DISTINCT exam_id,subject FROM questions WHERE exam_id IN ('
                . implode(',', array_fill(0, count($ids), '?'))
                . ') AND is_active=1 AND deleted_at IS NULL ORDER BY exam_id,subject'
            );
            $subjects->execute($ids);
            $byExam = [];
            foreach ($subjects->fetchAll() as $row) {
                $byExam[(int) $row['exam_id']][] = $row['subject'];
            }
            foreach ($items as &$item) {
                $item['subjects'] = $byExam[$item['id']] ?? [];
            }
            unset($item);
        }
        if ($id !== null) {
            if ($items === []) {
                throw new ApiException(404, 'Exam not found.');
            }
            return ['exam' => $items[0], 'server_now' => Clock::iso($now), 'expirations_pending' => $pending];
        }
        return ['items' => $items, 'pagination' => Query::pagination($page, $perPage, $total),
            'server_now' => Clock::iso($now), 'expirations_pending' => $pending];
    }

    public function results(array $user, array $query): array
    {
        $pending = $this->attempts->expireForStudent($user);
        $conditions = ['a.user_id=?', 'a.status IN (\'submitted\',\'expired\')'];
        $bindings = [(int) $user['id']];
        $subject = Query::choice($query, 'subject', Query::SUBJECTS);
        if ($subject !== null) {
            $conditions[] = 'JSON_CONTAINS(a.snapshot, JSON_OBJECT(\'subject\', ?), \'$.questions\')=1';
            $bindings[] = $subject;
        }
        if (isset($query['exam_id'])) {
            $conditions[] = 'a.exam_id=?';
            $bindings[] = Query::number($query, 'exam_id', 1, 999999999);
        }
        $passed = Query::choice($query, 'passed', ['true', 'false', '1', '0']);
        if ($passed !== null) {
            $conditions[] = 'a.passed=?';
            $bindings[] = (int) in_array($passed, ['true', '1'], true);
        }
        $sql = ' FROM attempts a WHERE ' . implode(' AND ', $conditions);
        $statement = $this->database->pdo()->prepare('SELECT COUNT(*)' . $sql);
        $statement->execute($bindings);
        $total = (int) $statement->fetchColumn();
        $page = Query::number($query, 'page', 1, 10000);
        $perPage = Query::number($query, 'per_page', 20, 100);
        $statement = $this->database->pdo()->prepare(
            'SELECT a.id,a.exam_id,a.attempt_number,a.status,a.started_at,a.deadline_at,a.submitted_at,'
            . 'a.score,a.max_score,a.percentage,a.passed,'
            . 'JSON_UNQUOTE(JSON_EXTRACT(a.snapshot,\'$.exam.title\')) AS exam_title'
            . $sql . ' ORDER BY a.submitted_at DESC,a.id DESC LIMIT ? OFFSET ?'
        );
        $this->bind($statement, $bindings);
        $statement->bindValue(count($bindings) + 1, $perPage, PDO::PARAM_INT);
        $statement->bindValue(count($bindings) + 2, ($page - 1) * $perPage, PDO::PARAM_INT);
        $statement->execute();
        $items = $statement->fetchAll();
        foreach ($items as &$item) {
            foreach (['id', 'exam_id', 'attempt_number'] as $field) {
                $item[$field] = (int) $item[$field];
            }
            foreach (['started_at', 'deadline_at', 'submitted_at'] as $field) {
                $item[$field] = Clock::iso($item[$field]);
            }
            $item['passed'] = (bool) $item['passed'];
        }
        unset($item);
        return ['items' => $items, 'pagination' => Query::pagination($page, $perPage, $total),
            'server_now' => Clock::iso(Clock::now($this->database->pdo())), 'expirations_pending' => $pending];
    }

    public function stats(array $user): array
    {
        $pending = $this->attempts->expireForStudent($user);
        $statement = $this->database->pdo()->prepare(
            'SELECT COUNT(*) AS completed_attempts,COALESCE(SUM(passed),0) AS passed_attempts,'
            . 'CAST(ROUND(AVG(percentage),2) AS DECIMAL(5,2)) AS average_percentage,'
            . 'MAX(percentage) AS best_percentage,COUNT(DISTINCT exam_id) AS exams_taken '
            . 'FROM attempts WHERE user_id=? AND status IN (\'submitted\',\'expired\')'
        );
        $statement->execute([$user['id']]);
        $stats = $statement->fetch();
        foreach (['completed_attempts', 'passed_attempts', 'exams_taken'] as $field) {
            $stats[$field] = (int) $stats[$field];
        }
        $stats['failed_attempts'] = $stats['completed_attempts'] - $stats['passed_attempts'];
        $stats['pass_rate'] = $stats['completed_attempts'] === 0 ? null
            : \App\Utils\Decimal::percentage($stats['passed_attempts'], $stats['completed_attempts']);
        return $stats + ['server_now' => Clock::iso(Clock::now($this->database->pdo())),
            'expirations_pending' => $pending];
    }

    public function leaderboard(array $user, array $query): array
    {
        $this->attempts->expireForStudent($user);
        $page = Query::number($query, 'page', 1, 10000);
        $perPage = Query::number($query, 'per_page', 20, 20);
        $eligible = 'SELECT a.user_id,u.name,COUNT(*) AS attempts,'
            . 'CAST(ROUND(AVG(a.percentage),2) AS DECIMAL(5,2)) AS average_percentage,'
            . 'MAX(a.percentage) AS best_percentage FROM attempts a JOIN users u ON u.id=a.user_id '
            . 'WHERE u.role=\'student\' AND u.is_active=1 AND u.leaderboard_opt_in=1 '
            . 'AND a.status IN (\'submitted\',\'expired\') GROUP BY a.user_id,u.name';
        $total = (int) $this->database->pdo()->query(
            'SELECT COUNT(*) FROM (' . $eligible . ') participants'
        )->fetchColumn();
        $ranked = 'WITH eligible AS (' . $eligible . '), ranked AS (SELECT eligible.*,'
            . 'ROW_NUMBER() OVER (ORDER BY average_percentage DESC,best_percentage DESC,user_id) AS position '
            . 'FROM eligible) ';
        $statement = $this->database->pdo()->prepare(
            $ranked . 'SELECT * FROM ranked ORDER BY position LIMIT ? OFFSET ?'
        );
        $statement->bindValue(1, $perPage, PDO::PARAM_INT);
        $statement->bindValue(2, ($page - 1) * $perPage, PDO::PARAM_INT);
        $statement->execute();
        $items = array_map(static fn (array $row): array => [
            'rank' => (int) $row['position'], 'display_name' => $row['name'],
            'attempts' => (int) $row['attempts'], 'average_percentage' => $row['average_percentage'],
            'best_percentage' => $row['best_percentage'], 'is_you' => (int) $row['user_id'] === (int) $user['id'],
        ], $statement->fetchAll());
        $own = $this->database->pdo()->prepare($ranked . 'SELECT position FROM ranked WHERE user_id=?');
        $own->execute([$user['id']]);
        $ownRank = $own->fetchColumn();
        return ['items' => $items, 'pagination' => Query::pagination($page, $perPage, $total),
            'your_rank' => $ownRank === false ? null : (int) $ownRank,
            'opted_in' => (bool) ($user['leaderboard_opt_in'] ?? false),
            'server_now' => Clock::iso(Clock::now($this->database->pdo()))];
    }

    private function publicExam(array $exam): array
    {
        $integerFields = ['id', 'duration_minutes', 'attempt_limit',
            'question_count', 'attempts_used', 'completed_attempts'];
        foreach ($integerFields as $key) {
            $exam[$key] = (int) $exam[$key];
        }
        foreach (['negative_marking_enabled', 'shuffle_questions', 'shuffle_options'] as $key) {
            $exam[$key] = (bool) $exam[$key];
        }
        $exam['active_attempt_id'] = $exam['active_attempt_id'] === null ? null : (int) $exam['active_attempt_id'];
        $exam['starts_at'] = Clock::iso($exam['starts_at']);
        $exam['ends_at'] = Clock::iso($exam['ends_at']);
        $exam['attempts_remaining'] = max(0, $exam['attempt_limit'] - $exam['attempts_used']);
        $exam['can_start'] = $exam['availability'] === 'available' && $exam['question_count'] > 0;
        $exam['can_resume'] = $exam['active_attempt_id'] !== null;
        return $exam;
    }

    private function bind(\PDOStatement $statement, array $bindings): void
    {
        foreach ($bindings as $index => $value) {
            $statement->bindValue($index + 1, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
    }
}
