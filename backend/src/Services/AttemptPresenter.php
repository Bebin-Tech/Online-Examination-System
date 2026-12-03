<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\Clock;

final class AttemptPresenter
{
    public function safe(array $attempt, array $answers, string $now): array
    {
        $snapshot = json_decode($attempt['snapshot'], true, 64, JSON_THROW_ON_ERROR);
        $byQuestion = [];
        foreach ($answers as $answer) {
            $byQuestion[(int) $answer['question_id']] = $answer;
        }
        $questions = [];
        foreach ($snapshot['questions'] as $question) {
            $answer = $byQuestion[(int) $question['id']] ?? [];
            // Explicit allowlist: never include private grading keys, even after submission here.
            $questions[] = ['id' => $question['id'], 'subject' => $question['subject'],
                'difficulty' => $question['difficulty'], 'prompt' => $question['prompt'],
                'marks' => $question['marks'], 'negative_marks' => $question['negative_marks'],
                'options' => array_map(static fn (array $option): array => [
                    'id' => $option['id'], 'text' => $option['text'],
                ], $question['options']),
                'selected_option_id' => isset($answer['selected_option_id'])
                    ? (int) $answer['selected_option_id'] : null,
                'marked_for_review' => (bool) ($answer['marked_for_review'] ?? false)];
        }
        return $this->timing($attempt, $now) + ['id' => (int) $attempt['id'],
            'exam' => $snapshot['exam'], 'attempt_number' => (int) $attempt['attempt_number'],
            'max_score' => $attempt['max_score'], 'questions' => $questions];
    }

    public function timing(array $attempt, string $now): array
    {
        return ['status' => $attempt['status'], 'started_at' => Clock::iso($attempt['started_at']),
            'server_now' => Clock::iso($now), 'deadline_at' => Clock::iso($attempt['deadline_at']),
            'answer_grace_seconds' => (int) $attempt['answer_grace_seconds'],
            'answer_revision' => (int) $attempt['answer_revision'],
            'submitted_at' => Clock::iso($attempt['submitted_at'])];
    }

    public function result(array $attempt, array $answers, string $now, GradingService $grading): array
    {
        $snapshot = json_decode($attempt['snapshot'], true, 64, JSON_THROW_ON_ERROR);
        $grade = $grading->grade($snapshot, $answers);
        $byQuestion = [];
        foreach ($grade['answers'] as $answer) {
            $byQuestion[$answer['question_id']] = $answer;
        }
        $review = [];
        foreach ($snapshot['questions'] as $question) {
            $review[] = $byQuestion[$question['id']] + ['prompt' => $question['prompt'],
                'subject' => $question['subject'], 'difficulty' => $question['difficulty'],
                'options' => $question['options'], 'correct_option_id' => $question['correct_option_id'],
                'explanation' => $question['explanation'], 'marks' => $question['marks'],
                'negative_marks' => $question['negative_marks']];
        }
        unset($grade['answers']);
        return $this->timing($attempt, $now) + ['id' => (int) $attempt['id'],
            'exam' => $snapshot['exam'], 'attempt_number' => (int) $attempt['attempt_number'],
            'score' => $attempt['score'], 'max_score' => $attempt['max_score'],
            'percentage' => $attempt['percentage'], 'passed' => (bool) $attempt['passed'],
            'raw_score' => $grade['raw_score'], 'correct' => $grade['correct'], 'wrong' => $grade['wrong'],
            'unanswered' => $grade['unanswered'], 'subjects' => $grade['subjects'], 'review' => $review];
    }
}
