<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\Clock;

/** Decisions use canonical UTC database timestamps, including their microseconds. */
final class AttemptTimer
{
    public static function canStart(string $now, string $opens, string $closes): bool
    {
        return $now >= $opens && $now < $closes;
    }

    public static function deadline(string $started, int $minutes, string $closes): string
    {
        return min(Clock::add($started, $minutes * 60), $closes);
    }

    public static function expired(array $attempt, string $now): bool
    {
        // Equality at the grace boundary is accepted. A single microsecond later is expired.
        return $attempt['status'] === 'in_progress'
            && $now > Clock::add($attempt['deadline_at'], (int) $attempt['answer_grace_seconds']);
    }
}
