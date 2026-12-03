<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
try {
    if ($argc !== 2 || $argv[1] !== '--confirm-empty-database') {
        throw new RuntimeException('Pass --confirm-empty-database for the initial empty database only.');
    }
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $pdo = $application->database->pdo();
    if ($pdo->query('SHOW TABLES')->fetchColumn() !== false) {
        throw new RuntimeException('Database is not empty. No schema changes were applied.');
    }
    $version = (string) $pdo->query('SELECT VERSION()')->fetchColumn();
    if (!str_starts_with($version, '8.') || str_contains($version, 'MariaDB')) {
        throw new RuntimeException('This initial schema requires MySQL 8.');
    }
    // MySQL DDL commits implicitly. Never retry a partial import over existing tables.
    $pdo->exec((string) file_get_contents('/srv/commerce/database/schema.sql'));
    fwrite(STDOUT, "Initial schema installed. Provision an Admin through the private CLI.\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Initial schema installation refused/failed (' . $error::class . "). Check private state.\n");
    exit(1);
}
