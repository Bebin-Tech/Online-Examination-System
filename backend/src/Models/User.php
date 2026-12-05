<?php

declare(strict_types=1);

namespace App\Models;

use App\Config\Database;

final class User
{
    public function __construct(private readonly Database $database)
    {
    }

    public function byId(int $id, bool $lock = false): ?array
    {
        $statement = $this->database->pdo()->prepare('SELECT * FROM users WHERE id = ?' . ($lock ? ' FOR UPDATE' : ''));
        $statement->execute([$id]);
        return $statement->fetch() ?: null;
    }

    public function byEmail(string $email, bool $lock = false): ?array
    {
        $statement = $this->database->pdo()->prepare(
            'SELECT * FROM users WHERE email = ?' . ($lock ? ' FOR UPDATE' : '')
        );
        $statement->execute([$email]);
        return $statement->fetch() ?: null;
    }

    public function create(string $name, string $email, string $hash, string $role = 'student'): int
    {
        $statement = $this->database->pdo()->prepare(
            'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
        );
        $statement->execute([$name, $email, $hash, $role]);
        return (int) $this->database->pdo()->lastInsertId();
    }

    public static function publicProfile(array $user): array
    {
        return ['id' => (int) $user['id'], 'name' => $user['name'], 'email' => $user['email'],
            'role' => $user['role'], 'is_active' => (bool) $user['is_active'],
            'leaderboard_opt_in' => (bool) ($user['leaderboard_opt_in'] ?? false),
            'created_at' => str_replace(' ', 'T', $user['created_at']) . 'Z'];
    }
}
