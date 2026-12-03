<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

try {
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $size = $argv[1] ?? '1000';
    if (!ctype_digit($size) || (int) $size < 1 || (int) $size > 10000 || count($argv) > 2) {
        throw new InvalidArgumentException('Cleanup batch size must be 1 to 10000.');
    }
    $counts = $application->database->transaction(function (PDO $pdo) use ($size): array {
        $statement = $pdo->prepare('DELETE FROM auth_rate_limits '
            . 'WHERE updated_at<DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 DAY) '
            . 'AND (blocked_until IS NULL OR blocked_until<=UTC_TIMESTAMP(6)) LIMIT ?');
        $statement->bindValue(1, (int) $size, PDO::PARAM_INT);
        $statement->execute();
        $rateLimits = $statement->rowCount();
        $statement = $pdo->prepare('DELETE FROM password_reset_tokens '
            . 'WHERE expires_at<DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 1 DAY) LIMIT ?');
        $statement->bindValue(1, (int) $size, PDO::PARAM_INT);
        $statement->execute();
        return ['rate_limits_removed' => $rateLimits, 'reset_tokens_removed' => $statement->rowCount()];
    });
    fwrite(STDOUT, json_encode($counts, JSON_THROW_ON_ERROR) . "\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Security-state cleanup failed (' . $error::class . "). Check configuration.\n");
    exit(1);
}
