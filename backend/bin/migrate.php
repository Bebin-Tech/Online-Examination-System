<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
try {
    $application = require dirname(__DIR__) . '/bootstrap.php';
    App\Config\SchemaUpdates::apply($application->database->pdo());
    fwrite(STDOUT, "Additive schema updates are ready. Existing grades and answers are preserved.\n");
} catch (Throwable $error) {
    fwrite(STDERR, "Schema update failed; inspect the private operator context before retrying.\n");
    exit(1);
}
