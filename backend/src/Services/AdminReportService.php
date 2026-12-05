<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use App\Utils\ApiException;
use App\Utils\Clock;
use App\Utils\Decimal;
use App\Utils\DownloadResponse;
use App\Utils\Query;
use PDO;

final class AdminReportService
{
    private const COLUMNS = 'a.id,a.user_id AS student_id,u.name AS student_name,u.email AS student_email,'
        . 'a.exam_id,JSON_UNQUOTE(JSON_EXTRACT(a.snapshot,\'$.exam.title\')) AS exam_title,'
        . 'a.attempt_number,a.status,a.started_at,a.deadline_at,a.submitted_at,'
        . 'a.score,a.max_score,a.percentage,a.passed';

    public function __construct(
        private readonly Database $database,
        private readonly AdminGuard $guard,
        private readonly AttemptService $attempts,
        private readonly AttemptPresenter $presenter,
        private readonly GradingService $grading,
        private readonly ResultFilters $filters,
        private readonly ResultsExportService $exports,
        private readonly AuditService $audit
    ) {
    }

    public function results(array $query): array
    {
        $pending = $this->refresh();
        [$from, $bindings] = $this->filters->build($query);
        $total = (int) $this->select('SELECT COUNT(*)' . $from, $bindings)->fetchColumn();
        $page = Query::number($query, 'page', 1, 10000);
        $perPage = Query::number($query, 'per_page', 20, 100);
        $rows = $this->select('SELECT ' . self::COLUMNS . $from . ' ORDER BY ' . $this->filters->order($query)
            . ' LIMIT ? OFFSET ?', [...$bindings, $perPage, ($page - 1) * $perPage])->fetchAll();
        return ['items' => array_map([$this, 'present'], $rows),
            'pagination' => Query::pagination($page, $perPage, $total),
            'server_now' => Clock::iso(Clock::now($this->database->pdo())), 'expirations_pending' => $pending];
    }

    public function review(int $id): array
    {
        $this->attempts->finalizeExpiredId($id);
        $statement = $this->select('SELECT * FROM attempts WHERE id=?', [$id]);
        $attempt = $statement->fetch();
        if (!$attempt) {
            throw new ApiException(404, 'Attempt not found.');
        }
        if ($attempt['status'] === 'in_progress') {
            throw new ApiException(409, 'Review is available only after finalization.');
        }
        $answers = $this->select('SELECT * FROM attempt_answers WHERE attempt_id=?', [$id])->fetchAll();
        $result = $this->presenter->result($attempt, $answers, Clock::now($this->database->pdo()), $this->grading);
        $student = $this->select('SELECT id,name,email FROM users WHERE id=?', [$attempt['user_id']])->fetch();
        $student['id'] = (int) $student['id'];
        $events = $this->select(
            'SELECT event_type,COUNT(*) AS count FROM attempt_events WHERE attempt_id=? GROUP BY event_type',
            [$id]
        )->fetchAll();
        foreach ($events as &$event) {
            $event['count'] = (int) $event['count'];
        }
        unset($event);
        return $result + ['student' => $student, 'integrity_events' => $events];
    }

    public function export(array $actor, array $query): DownloadResponse
    {
        $format = Query::choice($query, 'format', ['csv', 'pdf']) ?? 'csv';
        $this->refresh();
        return $this->guard->transaction($actor, function () use ($actor, $query, $format): DownloadResponse {
            [$from, $bindings] = $this->filters->build($query);
            $limit = $format === 'pdf' ? 200 : 5000;
            $rows = $this->select('SELECT ' . self::COLUMNS . $from . ' ORDER BY ' . $this->filters->order($query)
                . ' LIMIT ?', [...$bindings, $limit + 1])->fetchAll();
            if (count($rows) > $limit) {
                throw new ApiException(422, "This {$format} export exceeds {$limit} rows. Narrow the filters.");
            }
            $filters = array_diff_key($query, array_flip(['format', 'sort', 'direction']));
            $response = $this->exports->render(array_map([$this, 'present'], $rows), $format, $filters);
            $this->audit->record(
                (int) $actor['id'],
                'results.exported',
                null,
                null,
                ['format' => $format, 'count' => count($rows), 'filter_names' => array_keys($query)]
            );
            return $response;
        });
    }

    public function stats(array $query): array
    {
        $pending = $this->refresh();
        [$from, $bindings] = $this->filters->build($query);
        $summary = $this->select('SELECT COUNT(*) AS completed_attempts,COALESCE(SUM(a.passed),0) AS passed_attempts,'
            . 'CAST(ROUND(AVG(a.score),2) AS DECIMAL(10,2)) AS average_score,'
            . 'CAST(ROUND(AVG(a.percentage),2) AS DECIMAL(5,2)) AS average_percentage,'
            . 'COUNT(DISTINCT a.user_id) AS participating_students' . $from, $bindings)->fetch();
        foreach (['completed_attempts', 'passed_attempts', 'participating_students'] as $field) {
            $summary[$field] = (int) $summary[$field];
        }
        $summary['failed_attempts'] = $summary['completed_attempts'] - $summary['passed_attempts'];
        $summary['pass_rate'] = $summary['completed_attempts'] === 0 ? null
            : Decimal::percentage($summary['passed_attempts'], $summary['completed_attempts']);
        $perExam = $this->select('SELECT a.exam_id,'
            . 'MAX(JSON_UNQUOTE(JSON_EXTRACT(a.snapshot,\'$.exam.title\'))) AS exam_title,'
            . 'COUNT(*) AS attempts,CAST(ROUND(AVG(a.percentage),2) AS DECIMAL(5,2)) AS average_percentage,'
            . 'COALESCE(SUM(a.passed),0) AS passed_attempts' . $from
            . ' GROUP BY a.exam_id ORDER BY attempts DESC,a.exam_id LIMIT 100', $bindings)->fetchAll();
        foreach ($perExam as &$exam) {
            foreach (['exam_id', 'attempts', 'passed_attempts'] as $field) {
                $exam[$field] = (int) $exam[$field];
            }
            $exam['pass_rate'] = Decimal::percentage($exam['passed_attempts'], $exam['attempts']);
        }
        unset($exam);
        $top = $this->select(
            'SELECT a.user_id AS student_id,u.name AS student_name,COUNT(*) AS attempts,'
            . 'CAST(ROUND(AVG(a.percentage),2) AS DECIMAL(5,2)) AS average_percentage,'
            . 'MAX(a.percentage) AS best_percentage'
            . $from . ' AND u.leaderboard_opt_in=1 AND u.is_active=1 AND u.role=\'student\' GROUP BY a.user_id,u.name '
            . 'ORDER BY AVG(a.percentage) DESC,MAX(a.percentage) DESC,a.user_id LIMIT 10',
            $bindings
        )->fetchAll();
        foreach ($top as &$student) {
            $student['student_id'] = (int) $student['student_id'];
            $student['attempts'] = (int) $student['attempts'];
        }
        unset($student);
        return $summary + ['attempts_per_exam' => $perExam, 'top_performers' => $top,
            'server_now' => Clock::iso(Clock::now($this->database->pdo())), 'expirations_pending' => $pending];
    }

    private function refresh(): bool
    {
        $this->attempts->finalizeExpired(100);
        return (bool) $this->database->pdo()->query(
            'SELECT EXISTS(SELECT 1 FROM attempts WHERE status=\'in_progress\' '
            . 'AND DATE_ADD(deadline_at,INTERVAL answer_grace_seconds SECOND)<UTC_TIMESTAMP(6))'
        )->fetchColumn();
    }

    private function select(string $sql, array $bindings): \PDOStatement
    {
        $statement = $this->database->pdo()->prepare($sql);
        foreach ($bindings as $index => $value) {
            $statement->bindValue($index + 1, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $statement->execute();
        return $statement;
    }

    private function present(array $row): array
    {
        foreach (['id', 'student_id', 'exam_id', 'attempt_number'] as $field) {
            $row[$field] = (int) $row[$field];
        }
        foreach (['started_at', 'deadline_at', 'submitted_at'] as $field) {
            $row[$field] = Clock::iso($row[$field]);
        }
        $row['passed'] = (bool) $row['passed'];
        return $row;
    }
}
