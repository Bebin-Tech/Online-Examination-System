<?php

declare(strict_types=1);

namespace App\Models;

use App\Config\Database;

final class Attempt
{
    public function __construct(private readonly Database $database)
    {
    }

    public function owned(int $id, int $userId, bool $lock = false): ?array
    {
        $statement = $this->database->pdo()->prepare(
            'SELECT * FROM attempts WHERE id = ? AND user_id = ?' . ($lock ? ' FOR UPDATE' : '')
        );
        $statement->execute([$id, $userId]);
        return $statement->fetch() ?: null;
    }

    public function answers(int $attemptId): array
    {
        $statement = $this->database->pdo()->prepare('SELECT * FROM attempt_answers WHERE attempt_id = ?');
        $statement->execute([$attemptId]);
        return $statement->fetchAll();
    }

    public function active(int $userId, int $examId): ?array
    {
        $statement = $this->database->pdo()->prepare(
            'SELECT * FROM attempts WHERE user_id = ? AND exam_id = ? AND status = \'in_progress\' FOR UPDATE'
        );
        $statement->execute([$userId, $examId]);
        return $statement->fetch() ?: null;
    }
}
