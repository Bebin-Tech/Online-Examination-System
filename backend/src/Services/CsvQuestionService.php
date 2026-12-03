<?php

declare(strict_types=1);

namespace App\Services;

use App\Utils\AdminInput;
use App\Utils\ApiException;

final class CsvQuestionService
{
    private const HEADER = ['subject', 'difficulty', 'question', 'option_a', 'option_b', 'option_c', 'option_d',
        'correct_option', 'explanation', 'marks', 'negative_marks'];

    public function __construct(private readonly AdminAuthoringService $authoring)
    {
    }

    public function parse(string $content, int $examId): array
    {
        if (strlen($content) > 2097152) {
            throw new ApiException(413, 'CSV upload exceeds 2 MB.');
        }
        $exam = $this->authoring->exam($examId);
        if (str_starts_with($content, "\xEF\xBB\xBF")) {
            $content = substr($content, 3);
        }
        if ($content === '' || !mb_check_encoding($content, 'UTF-8') || str_contains($content, "\0")) {
            throw new ApiException(422, 'CSV must be nonempty UTF-8 text without null bytes.');
        }
        $this->validateQuotes($content);
        $stream = fopen('php://temp', 'w+');
        fwrite($stream, $content);
        rewind($stream);
        try {
            $header = fgetcsv($stream, 0, ',', '"', '');
            if ($header !== self::HEADER) {
                throw new ApiException(
                    422,
                    'CSV headers must match the documented template in order.',
                    ['header' => ['Expected: ' . implode(',', self::HEADER)]]
                );
            }
            $rows = [];
            $errors = [];
            $record = 1;
            while (($cells = fgetcsv($stream, 0, ',', '"', '')) !== false) {
                $record++;
                if ($cells === [null]) {
                    continue;
                }
                if (count($rows) + count($errors) >= 500) {
                    throw new ApiException(422, 'CSV is limited to 500 question rows.');
                }
                if (count($cells) !== count(self::HEADER)) {
                    $errors[] = ['row' => $record, 'errors' => ['columns' => ['Expected eleven columns.']]];
                    continue;
                }
                $raw = array_combine(self::HEADER, $cells);
                try {
                    $letter = strtoupper(trim($raw['correct_option']));
                    if (!in_array($letter, ['A', 'B', 'C', 'D'], true)) {
                        throw new ApiException(
                            422,
                            'Invalid correct option.',
                            ['correct_option' => ['Use A, B, C, or D.']]
                        );
                    }
                    $options = [];
                    foreach (['a', 'b', 'c', 'd'] as $key) {
                        $options[] = ['text' => $raw['option_' . $key], 'is_correct' => strtoupper($key) === $letter];
                    }
                    $data = ['exam_id' => $examId, 'subject' => trim($raw['subject']),
                        'difficulty' => trim($raw['difficulty']), 'prompt' => $raw['question'],
                        'explanation' => $raw['explanation'], 'options' => $options,
                        'marks_override' => trim($raw['marks']) === '' ? null : trim($raw['marks']),
                        'negative_marks_override' => trim($raw['negative_marks']) === ''
                            ? null : trim($raw['negative_marks'])];
                    $normalized = AdminInput::question($data, $exam);
                    unset($normalized['position']);
                    $normalized['is_active'] = (bool) $normalized['is_active'];
                    foreach ($normalized['options'] as &$option) {
                        $option['is_correct'] = (bool) $option['is_correct'];
                    }
                    unset($option);
                    $rows[] = ['row' => $record, 'question' => $normalized];
                } catch (ApiException $error) {
                    $errors[] = ['row' => $record, 'errors' => $error->errors ?? ['row' => [$error->getMessage()]]];
                }
            }
            if ($rows === [] && $errors === []) {
                throw new ApiException(422, 'CSV must include at least one question row.');
            }
            return ['valid' => $errors === [], 'row_count' => count($rows) + count($errors),
                'rows' => $rows, 'errors' => $errors];
        } finally {
            fclose($stream);
        }
    }

    public function commit(array $actor, int $examId, array $preview, string $content): array
    {
        if (!$preview['valid']) {
            throw new ApiException(422, 'CSV validation failed.', ['rows' => $preview['errors']]);
        }
        return $this->authoring->import(
            $actor,
            $examId,
            array_column($preview['rows'], 'question'),
            hash('sha256', $content)
        );
    }

    private function validateQuotes(string $content): void
    {
        // fgetcsv tolerates malformed closing quotes; reject them before parsing records.
        $state = 'start';
        $length = strlen($content);
        for ($i = 0; $i < $length; $i++) {
            $char = $content[$i];
            if ($state === 'quoted') {
                if ($char === '"') {
                    if ($i + 1 < $length && $content[$i + 1] === '"') {
                        $i++;
                    } else {
                        $state = 'closed';
                    }
                }
                continue;
            }
            if ($char === ',' || $char === "\n" || $char === "\r") {
                if ($char === "\r") {
                    if ($i + 1 >= $length || $content[$i + 1] !== "\n") {
                        throw new ApiException(422, 'Use LF or CRLF line endings in CSV files.');
                    }
                    $i++;
                }
                $state = 'start';
            } elseif ($char === '"' && $state === 'start') {
                $state = 'quoted';
            } elseif ($char === '"' || $state === 'closed') {
                throw new ApiException(422, 'CSV contains malformed quoted fields.');
            } else {
                $state = 'plain';
            }
        }
        if ($state === 'quoted') {
            throw new ApiException(422, 'CSV contains an unterminated quoted field.');
        }
    }
}
