<?php

declare(strict_types=1);

namespace App\Services;

use App\Models\Exam;
use App\Utils\ApiException;
use App\Utils\Decimal;

final class SnapshotService
{
    public function __construct(private readonly Exam $exams)
    {
    }

    public function create(array $exam): array
    {
        // Call with the exam row locked; all authoring mutations must lock the same row.
        $rows = $this->exams->questions((int) $exam['id']);
        if (count($rows) < 1 || count($rows) > 500) {
            throw new ApiException(409, 'This exam must contain between 1 and 500 active questions.');
        }
        $questions = [];
        $maximum = 0;
        foreach ($rows as $row) {
            $correct = array_filter($row['options'], static fn (array $option): bool => (bool) $option['is_correct']);
            if (count($row['options']) !== 4 || count($correct) !== 1) {
                throw new ApiException(409, 'This exam contains an incomplete question. Contact the administrator.');
            }
            $marks = (string) ($row['marks_override'] ?? $exam['marks_per_question']);
            $penalty = (bool) $exam['negative_marking_enabled']
                ? (string) ($row['negative_marks_override'] ?? $exam['negative_marks']) : '0.00';
            if (Decimal::units($marks) <= 0 || Decimal::units($penalty) > Decimal::units($marks)) {
                throw new ApiException(409, 'This exam has invalid marking settings. Contact the administrator.');
            }
            $options = array_map(static fn (array $option): array => [
                'id' => (int) $option['id'], 'text' => $option['option_text'],
            ], $row['options']);
            $questions[] = ['id' => (int) $row['id'], 'subject' => $row['subject'],
                'difficulty' => $row['difficulty'], 'prompt' => $row['prompt'], 'explanation' => $row['explanation'],
                'marks' => $marks, 'negative_marks' => $penalty,
                'correct_option_id' => (int) reset($correct)['id'],
                'options' => (bool) $exam['shuffle_options'] ? $this->shuffle($options) : $options];
            $maximum += Decimal::units($marks);
        }
        if ($maximum > 9999999999) {
            throw new ApiException(409, 'This exam exceeds the supported total marks.');
        }
        return ['version' => 1, 'exam' => ['id' => (int) $exam['id'], 'title' => $exam['title'],
            'description' => $exam['description'], 'instructions' => $exam['instructions'],
            'duration_minutes' => (int) $exam['duration_minutes'], 'pass_percentage' => $exam['pass_percentage']],
            'max_score' => Decimal::format($maximum),
            'questions' => (bool) $exam['shuffle_questions'] ? $this->shuffle($questions) : $questions];
    }

    private function shuffle(array $items): array
    {
        for ($i = count($items) - 1; $i > 0; $i--) {
            $j = random_int(0, $i);
            [$items[$i], $items[$j]] = [$items[$j], $items[$i]];
        }
        return $items;
    }
}
