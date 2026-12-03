<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Services\AttemptPresenter;
use App\Services\GradingService;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Tests\Fixtures\CommerceSnapshot;

final class GradingTest extends TestCase
{
    public static function gradingCases(): array
    {
        return [
            'all unanswered' => [[], '0.00', '0.00', '0.00', false, [0, 0, 2]],
            'all correct' => [[12, 21], '5.00', '5.00', '100.00', true, [2, 0, 0]],
            'correct and penalty' => [[12, 22], '1.25', '1.25', '25.00', false, [1, 1, 0]],
            'negative total floors once' => [[11, 22], '0.00', '-1.25', '0.00', false, [0, 2, 0]],
            'exact pass threshold' => [[12], '2.00', '2.00', '40.00', true, [1, 0, 1]],
        ];
    }

    #[DataProvider('gradingCases')]
    public function testGradesFromSnapshotWithExactDecimalArithmetic(
        array $selected,
        string $score,
        string $raw,
        string $percentage,
        bool $passed,
        array $counts
    ): void {
        $answers = [];
        foreach ($selected as $index => $option) {
            $answers[] = ['question_id' => $index + 1, 'selected_option_id' => $option];
        }
        $grade = (new GradingService())->grade(CommerceSnapshot::create(), $answers);
        self::assertSame($score, $grade['score']);
        self::assertSame($raw, $grade['raw_score']);
        self::assertSame('5.00', $grade['max_score']);
        self::assertSame($percentage, $grade['percentage']);
        self::assertSame($passed, $grade['passed']);
        self::assertSame($counts, [$grade['correct'], $grade['wrong'], $grade['unanswered']]);
    }

    public function testRoundedPercentageCannotTurnFailureIntoPass(): void
    {
        $snapshot = CommerceSnapshot::create();
        $snapshot['exam']['pass_percentage'] = '33.34';
        $snapshot['questions'][0]['marks'] = '66.67';
        $snapshot['questions'][1]['marks'] = '133.33';
        $grade = (new GradingService())->grade($snapshot, [['question_id' => 1, 'selected_option_id' => 12]]);
        self::assertSame('33.34', $grade['percentage']);
        self::assertFalse($grade['passed']);
    }

    public function testSubjectDeductionsRemainSignedWhileTotalFloorsAtZero(): void
    {
        $grade = (new GradingService())->grade(CommerceSnapshot::create(), [
            ['question_id' => 1, 'selected_option_id' => 11], ['question_id' => 2, 'selected_option_id' => 22],
        ]);
        self::assertSame('-0.50', $grade['subjects'][0]['score']);
        self::assertSame('-0.75', $grade['subjects'][1]['score']);
        self::assertSame('0.00', $grade['score']);
        self::assertSame('0.00', $grade['subjects'][0]['percentage']);
    }

    public function testZeroPenaltyStillCountsWrongAndNullRemainsUnanswered(): void
    {
        $snapshot = CommerceSnapshot::create();
        $snapshot['questions'][0]['negative_marks'] = '0.00';
        $grade = (new GradingService())->grade($snapshot, [
            ['question_id' => 1, 'selected_option_id' => 11], ['question_id' => 2, 'selected_option_id' => null],
        ]);
        self::assertSame('0.00', $grade['raw_score']);
        self::assertSame(1, $grade['wrong']);
        self::assertSame(1, $grade['unanswered']);
    }

    public function testInvalidSnapshotVersionIsRejected(): void
    {
        $snapshot = CommerceSnapshot::create();
        $snapshot['version'] = 999;
        $this->expectException(\UnexpectedValueException::class);
        (new GradingService())->grade($snapshot, []);
    }

    public function testSafeAttemptCannotExposeAnswerKeysEvenAfterFinalization(): void
    {
        $attempt = ['id' => 1, 'status' => 'submitted', 'snapshot' => json_encode(CommerceSnapshot::create()),
            'started_at' => '2026-12-03 12:00:00.000000', 'deadline_at' => '2026-12-03 12:30:00.000000',
            'answer_grace_seconds' => 5, 'answer_revision' => 1, 'submitted_at' => '2026-12-03 12:20:00.000000',
            'attempt_number' => 1, 'max_score' => '5.00'];
        $result = (new AttemptPresenter())->safe($attempt, [], '2026-12-03 12:21:00.000000');
        $json = json_encode($result, JSON_THROW_ON_ERROR);
        foreach (['snapshot', 'correct_option_id', 'is_correct', 'explanation', 'awarded_marks'] as $key) {
            self::assertStringNotContainsString('"' . $key . '"', $json);
        }
        self::assertSame([11, 12, 13, 14], array_column($result['questions'][0]['options'], 'id'));
    }
}
