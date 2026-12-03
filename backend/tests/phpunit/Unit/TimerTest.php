<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Services\AttemptTimer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class TimerTest extends TestCase
{
    public static function scheduleCases(): array
    {
        return [
            ['2026-12-03 11:59:59.999999', false],
            ['2026-12-03 12:00:00.000000', true],
            ['2026-12-03 12:59:59.999999', true],
            ['2026-12-03 13:00:00.000000', false],
            ['2026-12-03 13:00:00.000001', false],
        ];
    }

    #[DataProvider('scheduleCases')]
    public function testStartWindowIsInclusiveAtOpeningAndExclusiveAtClosing(string $now, bool $allowed): void
    {
        self::assertSame($allowed, AttemptTimer::canStart(
            $now,
            '2026-12-03 12:00:00.000000',
            '2026-12-03 13:00:00.000000'
        ));
    }

    public function testDurationSetsDeadlineWhenExamClosesLater(): void
    {
        self::assertSame('2026-12-03 12:30:00.123456', AttemptTimer::deadline(
            '2026-12-03 12:00:00.123456',
            30,
            '2026-12-03 13:00:00.000000'
        ));
    }

    public function testExamClosingTimeCapsAStartedAttempt(): void
    {
        self::assertSame('2026-12-03 12:15:00.000000', AttemptTimer::deadline(
            '2026-12-03 12:00:00.123456',
            30,
            '2026-12-03 12:15:00.000000'
        ));
    }

    public function testDeadlinePreservesMicrosecondsAcrossMidnight(): void
    {
        self::assertSame('2026-12-04 00:00:59.999999', AttemptTimer::deadline(
            '2026-12-03 23:59:59.999999',
            1,
            '2026-12-04 02:00:00.000000'
        ));
    }

    public static function expiryCases(): array
    {
        return [
            'before deadline' => ['in_progress', 5, '2026-12-03 12:29:59.999999', false],
            'at deadline' => ['in_progress', 5, '2026-12-03 12:30:00.000000', false],
            'inside transport grace' => ['in_progress', 5, '2026-12-03 12:30:04.999999', false],
            'exact grace boundary' => ['in_progress', 5, '2026-12-03 12:30:05.000000', false],
            'microsecond past grace' => ['in_progress', 5, '2026-12-03 12:30:05.000001', true],
            'zero grace equality' => ['in_progress', 0, '2026-12-03 12:30:00.000000', false],
            'zero grace exceeded' => ['in_progress', 0, '2026-12-03 12:30:00.000001', true],
            'submitted attempt' => ['submitted', 5, '2026-12-04 00:00:00.000000', false],
            'already expired attempt' => ['expired', 5, '2026-12-04 00:00:00.000000', false],
        ];
    }

    #[DataProvider('expiryCases')]
    public function testTransportGraceBoundaryNeverReopensTerminalAttempts(
        string $status,
        int $grace,
        string $now,
        bool $expired
    ): void {
        self::assertSame($expired, AttemptTimer::expired([
            'status' => $status, 'deadline_at' => '2026-12-03 12:30:00.000000',
            'answer_grace_seconds' => $grace,
        ], $now));
    }
}
