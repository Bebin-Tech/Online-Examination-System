<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

try {
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $limit = $argv[1] ?? '100';
    if (!ctype_digit($limit) || (int) $limit < 1 || (int) $limit > 1000 || count($argv) > 2) {
        throw new InvalidArgumentException('Usage: php bin/finalize-expired-attempts.php [batch-size: 1..1000]');
    }
    $count = $application->attempts->finalizeExpired((int) $limit);
    fwrite(STDOUT, "Finalized {$count} expired attempts.\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Expiry finalization failed (' . $error::class
        . "). Check configuration and private server logs.\n");
    exit(1);
}
