<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use App\Config\Database;
use App\Utils\ApiException;
use PDO;

final class RateLimiter
{
    public function __construct(private readonly Database $database, private readonly Config $config)
    {
    }

    public function key(string $bucket): string
    {
        return hash_hmac('sha256', $bucket, $this->config->string('JWT_SECRET'));
    }

    public function consume(string $bucket, int $limit, int $window = 900, int $lockout = 900): void
    {
        $key = $this->key($bucket);
        $retry = $this->database->transaction(function (PDO $pdo) use ($key, $limit, $window, $lockout): int {
            $now = time();
            $date = gmdate('Y-m-d H:i:s', $now);
            // The upsert obtains a row lock even when concurrent requests create the bucket.
            $statement = $pdo->prepare(
                'INSERT INTO auth_rate_limits (bucket_key, failures, window_started_at) VALUES (?, 0, ?) '
                . 'ON DUPLICATE KEY UPDATE bucket_key = auth_rate_limits.bucket_key'
            );
            $statement->execute([$key, $date]);
            $statement = $pdo->prepare('SELECT * FROM auth_rate_limits WHERE bucket_key = ? FOR UPDATE');
            $statement->execute([$key]);
            $row = $statement->fetch();
            $blocked = $row['blocked_until'] === null ? 0 : strtotime($row['blocked_until'] . ' UTC');
            if ($blocked > $now) {
                return $blocked - $now;
            }
            $start = strtotime($row['window_started_at'] . ' UTC');
            $reset = $blocked > 0 || $now >= $start + $window;
            $failures = ($reset ? 0 : (int) $row['failures']) + 1;
            $blockedUntil = $failures > $limit ? gmdate('Y-m-d H:i:s', $now + $lockout) : null;
            $statement = $pdo->prepare(
                'UPDATE auth_rate_limits SET failures = ?, window_started_at = ?, blocked_until = ? '
                . 'WHERE bucket_key = ?'
            );
            $statement->execute([$failures, $reset ? $date : $row['window_started_at'], $blockedUntil, $key]);
            return $failures > $limit ? $lockout : 0;
        });
        if ($retry > 0) {
            throw new ApiException(
                429,
                'Too many requests. Try again later.',
                null,
                ['Retry-After' => (string) $retry]
            );
        }
    }

    public function clear(string $bucket): void
    {
        $statement = $this->database->pdo()->prepare('DELETE FROM auth_rate_limits WHERE bucket_key = ?');
        $statement->execute([$this->key($bucket)]);
    }
}
