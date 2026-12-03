<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

try {
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $limit = $argv[1] ?? '10';
    if (!ctype_digit($limit) || (int) $limit < 1 || (int) $limit > 100 || count($argv) > 2) {
        throw new InvalidArgumentException('Mail batch size must be 1 to 100.');
    }
    $counts = $application->resetMail->dispatch((int) $limit);
    fwrite(STDOUT, json_encode($counts, JSON_THROW_ON_ERROR) . "\n");
    exit($counts['retry'] > 0 ? 1 : 0);
} catch (Throwable $error) {
    fwrite(STDERR, 'Reset delivery worker failed (' . $error::class . "). Check private logs and configuration.\n");
    exit(1);
}
