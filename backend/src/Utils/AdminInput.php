<?php

declare(strict_types=1);

namespace App\Utils;

use DateTimeImmutable;
use DateTimeZone;

final class AdminInput
{
    public static function text(mixed $value, string $field, int $maximum, bool $required = true): string
    {
        if (
            !is_string($value) || mb_strlen(trim($value)) > $maximum
            || ($required && trim($value) === '') || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $value)
        ) {
            Validator::fail([$field => ["Enter plain text of at most {$maximum} characters."]]);
        }
        return trim($value);
    }

    public static function integer(mixed $value, string $field, int $minimum, int $maximum): int
    {
        if (!is_int($value) || $value < $minimum || $value > $maximum) {
            Validator::fail([$field => ["Enter an integer between {$minimum} and {$maximum}."]]);
        }
        return $value;
    }

    public static function flag(mixed $value, string $field): int
    {
        if (!is_bool($value)) {
            Validator::fail([$field => ['Enter a JSON boolean.']]);
        }
        return (int) $value;
    }

    public static function decimal(mixed $value, string $field, int $minimum, int $maximum): string
    {
        if (
            (!is_string($value) && !is_int($value))
            || !preg_match('/^[0-9]{1,5}(?:\.[0-9]{1,2})?$/D', (string) $value)
        ) {
            Validator::fail([$field => ['Enter a decimal string with at most two decimal places.']]);
        }
        $units = Decimal::units((string) $value);
        if ($units < $minimum || $units > $maximum) {
            Validator::fail([$field => ['Value is outside the supported range.']]);
        }
        return Decimal::format($units);
    }

    public static function date(mixed $value, string $field): string
    {
        if (
            !is_string($value)
            || !preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?(?:Z|[+-]\d{2}:\d{2})$/D', $value)
        ) {
            Validator::fail([$field => ['Use an ISO 8601 timestamp with an explicit timezone.']]);
        }
        try {
            $date = new DateTimeImmutable($value);
            $errors = DateTimeImmutable::getLastErrors();
            if ($errors !== false && ($errors['warning_count'] || $errors['error_count'])) {
                throw new \InvalidArgumentException('Invalid date.');
            }
            $utc = $date->setTimezone(new DateTimeZone('UTC'));
            if ((int) $utc->format('Y') < 1000 || (int) $utc->format('Y') > 9999) {
                throw new \InvalidArgumentException('Unsupported year.');
            }
            return $utc->format('Y-m-d H:i:s.u');
        } catch (\Throwable) {
            Validator::fail([$field => ['Enter a valid timestamp.']]);
        }
        throw new \LogicException('Date validation failed.');
    }

    public static function exam(array $data, ?array $current = null): array
    {
        $defaults = ['title' => '', 'description' => '', 'instructions' => '', 'pass_percentage' => '40.00',
            'duration_minutes' => 30, 'marks_per_question' => '2.00', 'negative_marking_enabled' => false,
            'negative_marks' => '0.00', 'attempt_limit' => 1, 'shuffle_questions' => true,
            'shuffle_options' => true, 'status' => 'draft', 'is_active' => true];
        $allowed = [...array_keys($defaults), 'starts_at', 'ends_at'];
        Validator::only($data, $allowed);
        $merged = array_replace($defaults, $current ?? [], $data);
        $result = [];
        foreach (['title' => 200, 'description' => 4000, 'instructions' => 8000] as $field => $max) {
            $result[$field] = self::text($merged[$field], $field, $max, $field === 'title');
        }
        foreach (['starts_at', 'ends_at'] as $field) {
            $result[$field] = array_key_exists($field, $data) ? self::date($data[$field], $field)
                : ($current[$field] ?? self::date(null, $field));
        }
        if ($result['ends_at'] <= $result['starts_at']) {
            Validator::fail(['ends_at' => ['Closing time must be later than opening time.']]);
        }
        foreach (['duration_minutes' => 480, 'attempt_limit' => 65535] as $field => $max) {
            $result[$field] = self::integer((int) ($current[$field] ?? $defaults[$field]), $field, 1, $max);
            if (array_key_exists($field, $data)) {
                $result[$field] = self::integer($data[$field], $field, 1, $max);
            }
        }
        foreach (['negative_marking_enabled', 'shuffle_questions', 'shuffle_options', 'is_active'] as $field) {
            $result[$field] = array_key_exists($field, $data)
                ? self::flag($data[$field], $field) : (int) (bool) $merged[$field];
        }
        $result['pass_percentage'] = self::decimal($merged['pass_percentage'], 'pass_percentage', 0, 10000);
        $result['marks_per_question'] = self::decimal($merged['marks_per_question'], 'marks_per_question', 1, 9999999);
        $result['negative_marks'] = self::decimal($merged['negative_marks'], 'negative_marks', 0, 9999999);
        if (
            Decimal::units($result['negative_marks']) > Decimal::units($result['marks_per_question'])
            || (!$result['negative_marking_enabled'] && $result['negative_marks'] !== '0.00')
        ) {
            Validator::fail(['negative_marks' => ['Penalty must not exceed marks and must be zero when disabled.']]);
        }
        if (!in_array($merged['status'], ['draft', 'published', 'archived'], true)) {
            Validator::fail(['status' => ['Choose draft, published, or archived.']]);
        }
        $result['status'] = $merged['status'];
        if ($result['status'] === 'archived') {
            $result['is_active'] = 0;
        }
        return $result;
    }

    public static function question(array $data, array $exam, ?array $current = null): array
    {
        $defaults = ['subject' => '', 'difficulty' => 'medium', 'prompt' => '', 'explanation' => '',
            'marks_override' => null, 'negative_marks_override' => null, 'is_active' => true, 'options' => []];
        Validator::only($data, [...array_keys($defaults), 'exam_id', 'position']);
        if (
            array_key_exists('exam_id', $data)
            && self::integer($data['exam_id'], 'exam_id', 1, PHP_INT_MAX) !== (int) $exam['id']
        ) {
            Validator::fail(['exam_id' => ['A question cannot be moved between exams.']]);
        }
        $merged = array_replace($defaults, $current ?? [], $data);
        if (!in_array($merged['subject'], Query::SUBJECTS, true)) {
            Validator::fail(['subject' => ['Choose one of the six Commerce subjects.']]);
        }
        if (!in_array($merged['difficulty'], ['easy', 'medium', 'hard'], true)) {
            Validator::fail(['difficulty' => ['Choose easy, medium, or hard.']]);
        }
        $result = ['subject' => $merged['subject'], 'difficulty' => $merged['difficulty'],
            'prompt' => self::text($merged['prompt'], 'prompt', 10000),
            'explanation' => self::text($merged['explanation'], 'explanation', 10000, false),
            'is_active' => array_key_exists('is_active', $data) ? self::flag($data['is_active'], 'is_active')
                : (int) (bool) $merged['is_active']];
        foreach (['marks_override' => 1, 'negative_marks_override' => 0] as $field => $minimum) {
            $result[$field] = $merged[$field] === null ? null
                : self::decimal($merged[$field], $field, $minimum, 9999999);
        }
        $marks = $result['marks_override'] ?? $exam['marks_per_question'];
        $penalty = $result['negative_marks_override'] ?? $exam['negative_marks'];
        if (
            ((bool) $exam['negative_marking_enabled'] && Decimal::units($penalty) > Decimal::units($marks))
            || ($result['marks_override'] !== null && $result['negative_marks_override'] !== null
                && Decimal::units($result['negative_marks_override']) > Decimal::units($result['marks_override']))
        ) {
            Validator::fail(['negative_marks_override' => ['Effective penalty must not exceed marks.']]);
        }
        $result['position'] = array_key_exists('position', $data)
            ? self::integer($data['position'], 'position', 1, 65535) : (int) ($current['position'] ?? 0);
        if (!is_array($merged['options']) || count($merged['options']) !== 4) {
            Validator::fail(['options' => ['Provide exactly four options.']]);
        }
        $options = [];
        foreach ($merged['options'] as $row) {
            if (!is_array($row) && !$row instanceof \stdClass) {
                Validator::fail(['options' => ['Each option must be an object.']]);
            }
            $row = (array) $row;
            Validator::only($row, ['text', 'is_correct']);
            $options[] = ['text' => self::text($row['text'] ?? null, 'options', 1000),
                'is_correct' => self::flag($row['is_correct'] ?? null, 'options')];
        }
        if (
            array_sum(array_column($options, 'is_correct')) !== 1
            || count(array_unique(array_column($options, 'text'))) !== 4
        ) {
            Validator::fail(['options' => ['Options must be distinct with exactly one correct answer.']]);
        }
        $result['options'] = $options;
        return $result;
    }
}
