<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use App\Config\Database;
use App\Models\Attempt;
use App\Models\Exam;
use App\Models\User;
use App\Utils\ApiException;
use App\Utils\Clock;
use PDO;

final class AttemptService
{
    public function __construct(
        private readonly Database $database,
        private readonly Config $config,
        private readonly User $users,
        private readonly Exam $exams,
        private readonly Attempt $attempts,
        private readonly SnapshotService $snapshots,
        private readonly GradingService $grading,
        private readonly AttemptPresenter $presenter,
        private readonly TokenService $tokens,
        private readonly AuditService $audit
    ) {
    }

    public function start(array $authenticated, int $examId): array
    {
        $result = $this->database->transaction(function (PDO $pdo) use ($authenticated, $examId): array|ApiException {
            $user = $this->current($authenticated);
            $exam = $this->exams->byId($examId, true);
            if ($exam === null) {
                throw new ApiException(404, 'Exam not found.');
            }
            $now = Clock::now($pdo);
            $active = $this->attempts->active((int) $user['id'], $examId);
            if ($active !== null && !$this->isExpired($active, $now)) {
                return $this->started($active, $user, $now, false);
            }
            if ($active !== null) {
                $this->finish($active, $now, true);
            }
            // Return state errors as values so an expiry finalization above is still committed.
            if ($exam['deleted_at'] !== null || !(bool) $exam['is_active'] || $exam['status'] !== 'published') {
                return new ApiException(404, 'Exam not found.');
            }
            if (!AttemptTimer::canStart($now, $exam['starts_at'], $exam['ends_at'])) {
                return new ApiException(409, 'This exam is outside its scheduled start window.');
            }
            $statement = $pdo->prepare(
                'SELECT COUNT(*), COALESCE(MAX(attempt_number), 0) FROM attempts WHERE user_id=? AND exam_id=?'
            );
            $statement->execute([$user['id'], $examId]);
            [$count, $last] = $statement->fetch(PDO::FETCH_NUM);
            if ((int) $count >= (int) $exam['attempt_limit']) {
                return new ApiException(409, 'Your attempt limit for this exam has been reached.');
            }
            try {
                $snapshot = $this->snapshots->create($exam);
            } catch (ApiException $error) {
                return $error;
            }
            // Snapshot work can take time: capture the actual start only after preparing it.
            $now = Clock::now($pdo);
            if ($now >= $exam['ends_at']) {
                return new ApiException(409, 'This exam has closed.');
            }
            $deadline = AttemptTimer::deadline($now, (int) $exam['duration_minutes'], $exam['ends_at']);
            $grace = $this->config->integer('ANSWER_GRACE_SECONDS', 5, 0, 30);
            $statement = $pdo->prepare(
                'INSERT INTO attempts (user_id,exam_id,attempt_number,started_at,deadline_at,answer_grace_seconds,'
                . 'snapshot,max_score) VALUES (?,?,?,?,?,?,?,?)'
            );
            $statement->execute([$user['id'], $examId, (int) $last + 1, $now, $deadline, $grace,
                json_encode($snapshot, JSON_THROW_ON_ERROR), $snapshot['max_score']]);
            $id = (int) $pdo->lastInsertId();
            $values = [];
            $bindings = [];
            foreach ($snapshot['questions'] as $question) {
                $values[] = '(?,?)';
                array_push($bindings, $id, $question['id']);
            }
            // Precreate every answer row: even unanswered questions retain their historical FK.
            $statement = $pdo->prepare(
                'INSERT INTO attempt_answers (attempt_id,question_id) VALUES ' . implode(',', $values)
            );
            $statement->execute($bindings);
            $this->audit->record((int) $user['id'], 'attempt.started', 'attempt', $id);
            return $this->started($this->attempts->owned($id, (int) $user['id']), $user, $now, true);
        });
        return $this->unwrap($result);
    }

    public function resume(array $user, int $id): array
    {
        return $this->owned($user, $id, function (array $attempt, string $now): array {
            return $this->presenter->safe($attempt, $this->attempts->answers((int) $attempt['id']), $now);
        });
    }

    public function answer(array $user, int $id, int $revision, array $changes): array
    {
        $operation = function (array $attempt, string $now) use ($revision, $changes): array|ApiException {
            if ($attempt['status'] !== 'in_progress') {
                return new ApiException(409, 'This attempt is finalized; answers cannot be changed.');
            }
            $snapshot = json_decode($attempt['snapshot'], true, 64, JSON_THROW_ON_ERROR);
            $questions = array_column($snapshot['questions'], null, 'id');
            foreach ($changes as $change) {
                $question = $questions[$change['question_id']] ?? null;
                if (
                    $question === null || ($change['selected_option_id'] !== null
                    && !in_array($change['selected_option_id'], array_column($question['options'], 'id'), true))
                ) {
                    return new ApiException(422, 'Answer does not belong to this attempt.', [
                        'answers' => ['Use a question and option ID from the saved attempt.'],
                    ]);
                }
            }
            $current = (int) $attempt['answer_revision'];
            if ($revision === $current) {
                $saved = array_column($this->attempts->answers((int) $attempt['id']), null, 'question_id');
                foreach ($changes as $change) {
                    $row = $saved[$change['question_id']];
                    $selected = $row['selected_option_id'] === null ? null : (int) $row['selected_option_id'];
                    if (
                        $selected !== $change['selected_option_id']
                        || (bool) $row['marked_for_review'] !== $change['marked_for_review']
                    ) {
                        return $this->revisionConflict($current);
                    }
                }
                return $this->presenter->timing($attempt, $now) + ['id' => (int) $attempt['id'], 'saved' => true];
            }
            if ($revision !== $current + 1) {
                return $this->revisionConflict($current);
            }
            $statement = $this->database->pdo()->prepare(
                'UPDATE attempt_answers SET selected_option_id=?, marked_for_review=? '
                . 'WHERE attempt_id=? AND question_id=?'
            );
            foreach ($changes as $change) {
                $statement->execute([$change['selected_option_id'], (int) $change['marked_for_review'],
                    $attempt['id'], $change['question_id']]);
            }
            $statement = $this->database->pdo()->prepare('UPDATE attempts SET answer_revision=? WHERE id=?');
            $statement->execute([$revision, $attempt['id']]);
            $attempt['answer_revision'] = $revision;
            return $this->presenter->timing($attempt, $now) + ['id' => (int) $attempt['id'], 'saved' => true];
        };
        return $this->owned($user, $id, $operation);
    }

    public function submit(array $user, int $id): array
    {
        return $this->owned($user, $id, function (array $attempt, string $now): array {
            if ($attempt['status'] === 'in_progress') {
                $attempt = $this->finish($attempt, $now, $now >= $attempt['deadline_at']);
            }
            return $this->presenter->result(
                $attempt,
                $this->attempts->answers((int) $attempt['id']),
                $now,
                $this->grading
            );
        });
    }

    public function integrity(array $user, int $id, ?array $events = null): array
    {
        return $this->owned($user, $id, function (array $attempt, string $now) use ($id, $events): array|ApiException {
            $integrity = new AttemptIntegrityService($this->database);
            return $events === null ? $integrity->summary($id) : $integrity->record($attempt, $now, $events);
        });
    }

    public function result(array $user, int $id): array
    {
        return $this->owned($user, $id, function (array $attempt, string $now): array|ApiException {
            if ($attempt['status'] === 'in_progress') {
                return new ApiException(409, 'Results are available only after submission.');
            }
            return $this->presenter->result(
                $attempt,
                $this->attempts->answers((int) $attempt['id']),
                $now,
                $this->grading
            );
        });
    }

    public function expireForStudent(array $authenticated): bool
    {
        return $this->database->transaction(function (PDO $pdo) use ($authenticated): bool {
            $user = $this->current($authenticated);
            $now = Clock::now($pdo);
            $statement = $pdo->prepare(
                'SELECT * FROM attempts WHERE user_id=? AND status=\'in_progress\' '
                . 'AND DATE_ADD(deadline_at, INTERVAL answer_grace_seconds SECOND) < ? '
                . 'ORDER BY id LIMIT 100 FOR UPDATE'
            );
            $statement->execute([$user['id'], $now]);
            foreach ($statement->fetchAll() as $attempt) {
                $this->finish($attempt, $now, true);
            }
            $statement = $pdo->prepare(
                'SELECT EXISTS(SELECT 1 FROM attempts WHERE user_id=? AND status=\'in_progress\' '
                . 'AND DATE_ADD(deadline_at, INTERVAL answer_grace_seconds SECOND) < ?)'
            );
            $statement->execute([$user['id'], $now]);
            return (bool) $statement->fetchColumn();
        });
    }

    public function finalizeExpired(int $limit): int
    {
        if ($limit < 1 || $limit > 1000) {
            throw new \InvalidArgumentException('Finalization batch must contain 1 to 1000 attempts.');
        }
        $pdo = $this->database->pdo();
        $statement = $pdo->prepare(
            'SELECT id FROM attempts WHERE status=\'in_progress\' '
            . 'AND DATE_ADD(deadline_at, INTERVAL answer_grace_seconds SECOND) < UTC_TIMESTAMP(6) '
            . 'ORDER BY deadline_at,id LIMIT ?'
        );
        $statement->bindValue(1, $limit, PDO::PARAM_INT);
        $statement->execute();
        $count = 0;
        foreach ($statement->fetchAll() as $row) {
            $count += (int) $this->finalizeExpiredId((int) $row['id']);
        }
        return $count;
    }

    public function finalizeExpiredId(int $id): bool
    {
        return $this->database->transaction(function (PDO $pdo) use ($id): bool {
            $statement = $pdo->prepare('SELECT * FROM attempts WHERE id=? FOR UPDATE');
            $statement->execute([$id]);
            $attempt = $statement->fetch();
            $now = Clock::now($pdo);
            if (!$attempt || !$this->isExpired($attempt, $now)) {
                return false;
            }
            $this->finish($attempt, $now, true);
            return true;
        });
    }

    private function owned(array $authenticated, int $id, callable $operation): array
    {
        $transaction = function (PDO $pdo) use ($authenticated, $id, $operation): array|ApiException {
            $user = $this->current($authenticated);
            $attempt = $this->attempts->owned($id, (int) $user['id'], true);
            if ($attempt === null) {
                throw new ApiException(404, 'Attempt not found.');
            }
            // Check time after acquiring the lock, so waiting cannot extend the answer window.
            $now = Clock::now($pdo);
            if ($this->isExpired($attempt, $now)) {
                $attempt = $this->finish($attempt, $now, true);
            }
            return $operation($attempt, $now);
        };
        return $this->unwrap($this->database->transaction($transaction));
    }

    private function current(array $authenticated): array
    {
        $user = $this->users->byId((int) $authenticated['id'], true);
        if (
            $user === null || !(bool) $user['is_active'] || $user['role'] !== 'student'
            || (int) $user['token_version'] !== (int) $authenticated['token_version']
        ) {
            throw new ApiException(401, 'Your session has changed. Please log in again.');
        }
        return $user;
    }

    private function isExpired(array $attempt, string $now): bool
    {
        return AttemptTimer::expired($attempt, $now);
    }

    private function finish(array $attempt, string $now, bool $expired): array
    {
        $snapshot = json_decode($attempt['snapshot'], true, 64, JSON_THROW_ON_ERROR);
        $grade = $this->grading->grade($snapshot, $this->attempts->answers((int) $attempt['id']));
        $pdo = $this->database->pdo();
        $statement = $pdo->prepare(
            'UPDATE attempt_answers SET is_correct=?, awarded_marks=? WHERE attempt_id=? AND question_id=?'
        );
        foreach ($grade['answers'] as $answer) {
            $statement->execute([(int) $answer['is_correct'], $answer['awarded_marks'],
                $attempt['id'], $answer['question_id']]);
        }
        $status = $expired ? 'expired' : 'submitted';
        $statement = $pdo->prepare(
            'UPDATE attempts SET status=?, submitted_at=?, score=?, percentage=?, passed=? WHERE id=?'
        );
        $statement->execute([$status, $now, $grade['score'], $grade['percentage'],
            (int) $grade['passed'], $attempt['id']]);
        // Expiry is a system action. NULL actor also avoids acquiring a user FK lock in cron.
        $this->audit->record(
            $expired ? null : (int) $attempt['user_id'],
            'attempt.' . $status,
            'attempt',
            (int) $attempt['id']
        );
        return array_replace($attempt, ['status' => $status, 'submitted_at' => $now,
            'score' => $grade['score'], 'percentage' => $grade['percentage'], 'passed' => (int) $grade['passed']]);
    }

    private function started(array $attempt, array $user, string $now, bool $created): array
    {
        $lifetime = max(
            $this->config->integer('JWT_TTL_SECONDS', 7200, 300, 43200),
            Clock::remaining($now, Clock::add($attempt['deadline_at'], (int) $attempt['answer_grace_seconds'])) + 900
        );
        return ['attempt' => $this->presenter->safe($attempt, $this->attempts->answers((int) $attempt['id']), $now),
            'session' => $this->tokens->issue($user, min(43200, $lifetime)), 'created' => $created];
    }

    private function revisionConflict(int $current): ApiException
    {
        return new ApiException(
            409,
            'Answer revision conflict. Reload the saved attempt before retrying.',
            ['revision' => ['Current server revision is ' . $current . '.']]
        );
    }

    private function unwrap(array|ApiException $result): array
    {
        if ($result instanceof ApiException) {
            throw $result;
        }
        return $result;
    }
}
