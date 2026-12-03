<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use App\Models\Exam;
use App\Utils\AdminInput;
use App\Utils\ApiException;
use App\Utils\Clock;
use App\Utils\Decimal;
use PDO;

final class AdminAuthoringService
{
    public function __construct(
        private readonly Database $database,
        private readonly AdminGuard $guard,
        private readonly Exam $exams,
        private readonly SnapshotService $snapshots,
        private readonly AuditService $audit
    ) {
    }

    public function exam(int $id, bool $lock = false, bool $allowDeleted = false): array
    {
        $exam = $this->exams->byId($id, $lock);
        if ($exam === null || (!$allowDeleted && $exam['deleted_at'] !== null)) {
            throw new ApiException(404, 'Exam not found.');
        }
        return $exam;
    }

    public function saveExam(array $actor, array $data, ?int $id): array
    {
        return $this->guard->transaction($actor, function (PDO $pdo) use ($actor, $data, $id): array {
            $current = $id === null ? null : $this->exam($id, true);
            $fields = AdminInput::exam($data, $current);
            if ($id === null) {
                $fields['created_by'] = (int) $actor['id'];
                $id = $this->insert('exams', $fields);
            } else {
                $this->update('exams', $id, $fields);
            }
            $exam = $this->exam($id);
            $this->validateExam($exam);
            $this->audit->record(
                (int) $actor['id'],
                $current === null ? 'exam.created' : 'exam.updated',
                'exam',
                $id,
                ['fields' => array_keys($data)]
            );
            return $this->presentExam($exam);
        });
    }

    public function deleteExam(array $actor, int $id): array
    {
        return $this->guard->transaction($actor, function (PDO $pdo) use ($actor, $id): array {
            $exam = $this->exam($id, true, true);
            if ($exam['deleted_at'] === null) {
                $statement = $pdo->prepare(
                    'UPDATE exams SET status=\'archived\',is_active=0,deleted_at=UTC_TIMESTAMP(6) WHERE id=?'
                );
                $statement->execute([$id]);
                $this->audit->record((int) $actor['id'], 'exam.archived', 'exam', $id);
            }
            return $this->presentExam($this->exam($id, false, true));
        });
    }

    public function question(int $id): array
    {
        $statement = $this->database->pdo()->prepare('SELECT * FROM questions WHERE id=?');
        $statement->execute([$id]);
        $question = $statement->fetch();
        if (!$question || $question['deleted_at'] !== null) {
            throw new ApiException(404, 'Question not found.');
        }
        $statement = $this->database->pdo()->prepare(
            'SELECT id,option_text AS text,position,is_correct FROM options WHERE question_id=? ORDER BY position,id'
        );
        $statement->execute([$id]);
        $question['options'] = $statement->fetchAll();
        foreach ($question['options'] as &$option) {
            $option['id'] = (int) $option['id'];
            $option['position'] = (int) $option['position'];
            $option['is_correct'] = (bool) $option['is_correct'];
        }
        unset($option);
        foreach (['id', 'exam_id', 'position'] as $key) {
            $question[$key] = (int) $question[$key];
        }
        $question['is_active'] = (bool) $question['is_active'];
        $question['created_at'] = Clock::iso($question['created_at']);
        $question['updated_at'] = Clock::iso($question['updated_at']);
        return $question;
    }

    public function saveQuestion(array $actor, array $data, ?int $id): array
    {
        // Discover the immutable parent before opening a repeatable-read transaction.
        // The first consistent read inside the transaction must occur AFTER the exam lock.
        $examId = $id === null ? AdminInput::integer($data['exam_id'] ?? null, 'exam_id', 1, PHP_INT_MAX)
            : $this->question($id)['exam_id'];
        return $this->guard->transaction($actor, function (PDO $pdo) use ($actor, $data, $id, $examId): array {
            $current = null;
            $exam = $this->exam($examId, true);
            if ($id !== null) {
                $current = $this->question($id);
                $current['options'] = array_map(static fn (array $option): array => [
                    'text' => $option['text'], 'is_correct' => $option['is_correct'],
                ], $current['options']);
            }
            $fields = AdminInput::question($data, $exam, $current);
            $options = $fields['options'];
            unset($fields['options']);
            if ($id === null) {
                $fields['exam_id'] = $examId;
                $fields['position'] = $fields['position'] ?: $this->nextPosition($examId);
                $id = $this->insert('questions', $fields);
                $this->replaceOptions($id, $options);
            } else {
                $this->update('questions', $id, $fields);
                if (array_key_exists('options', $data)) {
                    $this->replaceOptions($id, $options);
                }
            }
            $this->validateExam($this->exam($examId));
            $this->audit->record(
                (int) $actor['id'],
                $current === null ? 'question.created' : 'question.updated',
                'question',
                $id,
                ['exam_id' => $examId, 'fields' => array_keys($data)]
            );
            return $this->question($id);
        });
    }

    public function deleteQuestion(array $actor, int $id): array
    {
        $statement = $this->database->pdo()->prepare('SELECT exam_id FROM questions WHERE id=?');
        $statement->execute([$id]);
        $examId = $statement->fetchColumn();
        if ($examId === false) {
            throw new ApiException(404, 'Question not found.');
        }
        return $this->guard->transaction($actor, function (PDO $pdo) use ($actor, $id, $examId): array {
            $exam = $this->exam((int) $examId, true);
            $statement = $pdo->prepare('SELECT exam_id,deleted_at FROM questions WHERE id=?');
            $statement->execute([$id]);
            $row = $statement->fetch();
            if ($row['deleted_at'] === null) {
                $statement = $pdo->prepare('UPDATE questions SET is_active=0,deleted_at=UTC_TIMESTAMP(6) WHERE id=?');
                $statement->execute([$id]);
                $this->validateExam($exam);
                $this->audit->record(
                    (int) $actor['id'],
                    'question.deleted',
                    'question',
                    $id,
                    ['exam_id' => (int) $row['exam_id']]
                );
            }
            return ['id' => $id, 'deleted' => true];
        });
    }

    public function import(array $actor, int $examId, array $rows, string $digest): array
    {
        return $this->guard->transaction($actor, function () use ($actor, $examId, $rows, $digest): array {
            $exam = $this->exam($examId, true);
            $position = $this->nextPosition($examId);
            $ids = [];
            foreach ($rows as $row) {
                // Preview can become stale. Validate again against locked current exam settings.
                unset($row['position']);
                $row['is_active'] = (bool) $row['is_active'];
                foreach ($row['options'] as &$option) {
                    $option['is_correct'] = (bool) $option['is_correct'];
                }
                unset($option);
                $row = AdminInput::question($row, $exam);
                $options = $row['options'];
                unset($row['options']);
                $row['exam_id'] = $examId;
                $row['position'] = $position++;
                if ($row['position'] > 65535) {
                    throw new ApiException(409, 'Question positions exceed the supported range.');
                }
                $id = $this->insert('questions', $row);
                $this->replaceOptions($id, $options);
                $ids[] = $id;
            }
            $this->validateExam($exam);
            $this->audit->record(
                (int) $actor['id'],
                'questions.csv_imported',
                'exam',
                $examId,
                ['count' => count($ids), 'sha256' => $digest]
            );
            return ['exam_id' => $examId, 'imported' => count($ids), 'question_ids' => $ids];
        });
    }

    public function presentExam(array $exam): array
    {
        foreach (['id', 'duration_minutes', 'attempt_limit'] as $key) {
            $exam[$key] = (int) $exam[$key];
        }
        $exam['created_by'] = $exam['created_by'] === null ? null : (int) $exam['created_by'];
        foreach (['is_active', 'negative_marking_enabled', 'shuffle_questions', 'shuffle_options'] as $key) {
            $exam[$key] = (bool) $exam[$key];
        }
        foreach (['starts_at', 'ends_at', 'created_at', 'updated_at', 'deleted_at'] as $key) {
            $exam[$key] = Clock::iso($exam[$key]);
        }
        return $exam;
    }

    private function validateExam(array $exam): void
    {
        $questions = $this->exams->questions((int) $exam['id']);
        if (count($questions) > 500) {
            throw new ApiException(409, 'An exam supports at most 500 active questions.');
        }
        foreach ($questions as $question) {
            $marks = $question['marks_override'] ?? $exam['marks_per_question'];
            $penalty = $question['negative_marks_override'] ?? $exam['negative_marks'];
            if ((bool) $exam['negative_marking_enabled'] && Decimal::units($penalty) > Decimal::units($marks)) {
                throw new ApiException(422, 'Exam settings would make an active question penalty exceed its marks.');
            }
        }
        if ($exam['status'] === 'published') {
            $this->snapshots->create($exam);
        }
    }

    private function nextPosition(int $examId): int
    {
        $statement = $this->database->pdo()->prepare(
            'SELECT COALESCE(MAX(position),0)+1 FROM questions WHERE exam_id=?'
        );
        $statement->execute([$examId]);
        $position = (int) $statement->fetchColumn();
        if ($position > 65535) {
            throw new ApiException(409, 'Question position limit reached.');
        }
        return $position;
    }

    private function replaceOptions(int $id, array $options): void
    {
        // Historical selections reference snapshot IDs; live replacement does not rewrite history.
        $statement = $this->database->pdo()->prepare('DELETE FROM options WHERE question_id=?');
        $statement->execute([$id]);
        $statement = $this->database->pdo()->prepare(
            'INSERT INTO options (question_id,option_text,position,is_correct) VALUES (?,?,?,?)'
        );
        foreach ($options as $index => $option) {
            $statement->execute([$id, $option['text'], $index + 1, (int) $option['is_correct']]);
        }
    }

    private function insert(string $table, array $fields): int
    {
        // Table/column identifiers come exclusively from the internal allowlisted normalizers above.
        $statement = $this->database->pdo()->prepare(
            'INSERT INTO ' . $table . ' (' . implode(',', array_keys($fields)) . ') VALUES ('
            . implode(',', array_fill(0, count($fields), '?')) . ')'
        );
        $statement->execute(array_values($fields));
        return (int) $this->database->pdo()->lastInsertId();
    }

    private function update(string $table, int $id, array $fields): void
    {
        $assignments = array_map(static fn (string $field): string => $field . '=?', array_keys($fields));
        $statement = $this->database->pdo()->prepare(
            'UPDATE ' . $table . ' SET ' . implode(',', $assignments) . ' WHERE id=?'
        );
        $statement->execute([...array_values($fields), $id]);
    }
}
