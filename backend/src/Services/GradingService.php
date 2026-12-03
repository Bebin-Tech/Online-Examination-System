<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\Decimal;
use UnexpectedValueException;

final class GradingService
{
    public function grade(array $snapshot, array $answers): array
    {
        if (($snapshot['version'] ?? null) !== 1 || empty($snapshot['questions'])) {
            throw new UnexpectedValueException('Unsupported or empty assessment snapshot.');
        }
        $byQuestion = [];
        foreach ($answers as $answer) {
            $byQuestion[(int) $answer['question_id']] = $answer;
        }
        $total = 0;
        $maximum = 0;
        $correct = 0;
        $wrong = 0;
        $unanswered = 0;
        $graded = [];
        $subjects = [];
        foreach ($snapshot['questions'] as $question) {
            $id = (int) $question['id'];
            $selected = $byQuestion[$id]['selected_option_id'] ?? null;
            $selected = $selected === null ? null : (int) $selected;
            $isCorrect = $selected !== null && $selected === (int) $question['correct_option_id'];
            $marks = Decimal::units($question['marks']);
            $penalty = Decimal::units($question['negative_marks']);
            $awarded = $selected === null ? 0 : ($isCorrect ? $marks : -$penalty);
            $state = $selected === null ? 'unanswered' : ($isCorrect ? 'correct' : 'wrong');
            $correct += (int) ($state === 'correct');
            $wrong += (int) ($state === 'wrong');
            $unanswered += (int) ($state === 'unanswered');
            $maximum += $marks;
            $total += $awarded;
            $graded[] = ['question_id' => $id, 'selected_option_id' => $selected,
                'is_correct' => $isCorrect, 'awarded_marks' => Decimal::format($awarded), 'state' => $state];
            $subject = $question['subject'];
            $subjects[$subject] ??= ['subject' => $subject, 'score_units' => 0, 'max_units' => 0,
                'correct' => 0, 'wrong' => 0, 'unanswered' => 0, 'question_count' => 0];
            $subjects[$subject]['score_units'] += $awarded;
            $subjects[$subject]['max_units'] += $marks;
            $subjects[$subject][$state]++;
            $subjects[$subject]['question_count']++;
        }
        $breakdown = [];
        ksort($subjects);
        foreach ($subjects as $subject) {
            $score = $subject['score_units'];
            $max = $subject['max_units'];
            unset($subject['score_units'], $subject['max_units']);
            $breakdown[] = $subject + ['score' => Decimal::format($score), 'max_score' => Decimal::format($max),
                'percentage' => Decimal::percentage($score, $max)];
        }
        $score = max(0, $total);
        $pass = Decimal::units($snapshot['exam']['pass_percentage']);
        return ['score' => Decimal::format($score), 'raw_score' => Decimal::format($total),
            'max_score' => Decimal::format($maximum), 'percentage' => Decimal::percentage($score, $maximum),
            'passed' => $score * 10000 >= $maximum * $pass,
            'correct' => $correct, 'wrong' => $wrong, 'unanswered' => $unanswered,
            'answers' => $graded, 'subjects' => $breakdown];
    }
}
