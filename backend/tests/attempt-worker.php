<?php

declare(strict_types=1);

use App\Utils\ApiException;

if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'testing') {
    exit(1);
}

try {
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $input = json_decode(stream_get_contents(STDIN), true, 16, JSON_THROW_ON_ERROR);
    $user = $application->users->byId((int) ($input['user_id'] ?? 0));
    $result = match ($input['operation']) {
        'start' => $application->attempts->start($user, (int) $input['exam_id']),
        'submit' => $application->attempts->submit($user, (int) $input['attempt_id']),
        'answer' => $application->attempts->answer($user, (int) $input['attempt_id'],
            (int) $input['revision'], $input['answers']),
        'expire' => ['finalized' => $application->attempts->finalizeExpired(100)],
        'admin-question' => $application->authoring->saveQuestion($user, $input['data'], (int) $input['question_id']),
        default => throw new InvalidArgumentException('Unsupported test operation.'),
    };
    echo json_encode(['status' => 200, 'data' => $result], JSON_THROW_ON_ERROR);
} catch (ApiException $error) {
    echo json_encode(['status' => $error->status, 'data' => null], JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    fwrite(STDERR, $error::class . ': ' . $error->getMessage() . "\n");
    exit(1);
}
