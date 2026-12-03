<?php

declare(strict_types=1);

namespace App\Utils;

use DateTimeImmutable;
use DateTimeZone;
use PDO;

final class Clock
{
    public static function now(PDO $pdo): string
    {
        return (string) $pdo->query('SELECT UTC_TIMESTAMP(6)')->fetchColumn();
    }

    public static function add(string $date, int $seconds): string
    {
        return (new DateTimeImmutable($date, new DateTimeZone('UTC')))
            ->modify(($seconds >= 0 ? '+' : '') . $seconds . ' seconds')->format('Y-m-d H:i:s.u');
    }

    public static function iso(?string $date): ?string
    {
        return $date === null ? null : str_replace(' ', 'T', $date) . 'Z';
    }

    public static function remaining(string $now, string $deadline): int
    {
        $zone = new DateTimeZone('UTC');
        $from = new DateTimeImmutable($now, $zone);
        $to = new DateTimeImmutable($deadline, $zone);
        return max(0, $to->getTimestamp() - $from->getTimestamp() + 1);
    }
}
