<?php

declare(strict_types=1);

use App\Services\AttemptPresenter;
use App\Services\GradingService;
use App\Utils\Clock;
use App\Utils\Decimal;

require dirname(__DIR__) . '/vendor/autoload.php';

$count = 0;
$check = static function (bool $condition, string $label) use (&$count): void {
    if (!$condition) {
        throw new RuntimeException($label);
    }
    $count++;
    fwrite(STDOUT, "PASS: {$label}\n");
};
$grading = new GradingService();
$snapshot = ['version' => 1, 'exam' => ['id' => 1, 'title' => 'Snapshot', 'pass_percentage' => '40.00'],
    'questions' => [
        ['id' => 1, 'subject' => 'Accountancy', 'marks' => '2.00', 'negative_marks' => '0.50',
            'correct_option_id' => 12, 'prompt' => 'Question A', 'difficulty' => 'easy', 'explanation' => 'Private A',
            'options' => [['id' => 11, 'text' => 'A', 'is_correct' => false], ['id' => 12, 'text' => 'B']]],
        ['id' => 2, 'subject' => 'Banking', 'marks' => '3.00', 'negative_marks' => '0.75',
            'correct_option_id' => 21, 'prompt' => 'Question B', 'difficulty' => 'medium', 'explanation' => 'Private B',
            'options' => [['id' => 21, 'text' => 'C'], ['id' => 22, 'text' => 'D']]],
    ]];
$grade = $grading->grade($snapshot, []);
$check($grade['score'] === '0.00' && $grade['unanswered'] === 2, 'unanswered questions score zero');
$check($grade['passed'] === false, 'empty answers fail a positive threshold');
$answers = [['question_id' => 1, 'selected_option_id' => 12], ['question_id' => 2, 'selected_option_id' => 22]];
$grade = $grading->grade($snapshot, $answers);
$check($grade['score'] === '1.25' && $grade['percentage'] === '25.00', 'correct and negative marks combine exactly');
$check(
    $grade['correct'] === 1 && $grade['wrong'] === 1 && $grade['unanswered'] === 0,
    'answer counts are mutually exclusive'
);
$check($grade['subjects'][1]['score'] === '-0.75', 'subject scores retain signed penalties');
$grade = $grading->grade($snapshot, [
    ['question_id' => 1, 'selected_option_id' => 11],
    ['question_id' => 2, 'selected_option_id' => 22],
]);
$check($grade['raw_score'] === '-1.25' && $grade['score'] === '0.00', 'total score floors at zero after summing');
$grade = $grading->grade($snapshot, [['question_id' => 1, 'selected_option_id' => 12]]);
$check($grade['score'] === '2.00' && $grade['passed'], 'exact pass threshold is inclusive');
$all = [['question_id' => 1, 'selected_option_id' => 12], ['question_id' => 2, 'selected_option_id' => 21]];
$grade = $grading->grade($snapshot, $all);
$check($grade['score'] === '5.00' && $grade['percentage'] === '100.00', 'all correct gives full marks');
$noPenalty = $snapshot;
$noPenalty['questions'][0]['negative_marks'] = '0.00';
$grade = $grading->grade($noPenalty, [['question_id' => 1, 'selected_option_id' => 11]]);
$check($grade['raw_score'] === '0.00' && $grade['wrong'] === 1, 'wrong answer can have zero penalty');
$boundary = $snapshot;
$boundary['exam']['pass_percentage'] = '33.34';
$boundary['questions'][0]['marks'] = '66.67';
$boundary['questions'][1]['marks'] = '133.33';
$grade = $grading->grade($boundary, [['question_id' => 1, 'selected_option_id' => 12]]);
$check($grade['percentage'] === '33.34' && !$grade['passed'], 'rounded display never determines pass/fail');
$check(Decimal::units('0.01') === 1 && Decimal::units('10.5') === 1050, 'decimal parsing avoids binary floats');
$check(Decimal::format(-1) === '-0.01', 'small signed marks format correctly');
$check(Decimal::percentage(1, 6) === '16.67', 'percentage uses integer half-up rounding');
$check(
    Clock::add('2026-12-03 23:59:59.123456', 2) === '2026-12-04 00:00:01.123456',
    'deadline arithmetic preserves precision across days'
);
$check(Clock::iso('2026-12-03 12:00:00.123456') === '2026-12-03T12:00:00.123456Z', 'UTC timing uses ISO format');
$attempt = ['id' => 1, 'status' => 'in_progress', 'snapshot' => json_encode($snapshot, JSON_THROW_ON_ERROR),
    'started_at' => '2026-12-03 12:00:00.000000', 'deadline_at' => '2026-12-03 12:30:00.000000',
    'answer_grace_seconds' => 5, 'answer_revision' => 3, 'submitted_at' => null, 'attempt_number' => 1,
    'max_score' => '5.00'];
$presenter = new AttemptPresenter();
$safe = $presenter->safe($attempt, $answers, '2026-12-03 12:01:00.000000');
$encoded = json_encode($safe, JSON_THROW_ON_ERROR);
$check(
    !str_contains($encoded, 'correct_option_id') && !str_contains($encoded, 'is_correct')
    && !str_contains($encoded, 'explanation') && !str_contains($encoded, 'snapshot'),
    'safe response strips private grading keys'
);
$check(
    $safe['questions'][0]['options'][0]['id'] === 11 && $safe['questions'][1]['id'] === 2,
    'presenter preserves saved order'
);
$check(
    $safe['questions'][0]['selected_option_id'] === 12 && $safe['answer_revision'] === 3,
    'presenter returns saved answer and revision'
);
$attempt['status'] = 'submitted';
$terminal = json_encode($presenter->safe($attempt, [], '2026-12-03 12:01:00.000000'), JSON_THROW_ON_ERROR);
$check(!str_contains($terminal, 'correct_option_id'), 'resume response stays safe even for terminal attempts');
fwrite(STDOUT, "{$count} grading/presentation checks passed.\n");
