<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
try {
    $application = require '/srv/commerce/backend/bootstrap.php';
    $pdo = $application->database->pdo();
    $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    $required = ['users', 'exams', 'questions', 'options', 'attempts', 'attempt_answers', 'audit_logs',
        'password_reset_tokens', 'auth_rate_limits', 'attempt_events'];
    if ($tables === []) {
        $version = (string) $pdo->query('SELECT VERSION()')->fetchColumn();
        if (!str_starts_with($version, '8.') || str_contains($version, 'MariaDB')) {
            throw new RuntimeException('MySQL 8 is required.');
        }
        // The account is scoped to the dedicated exam database. Never drop/rebuild existing tables.
        $pdo->exec((string) file_get_contents('/srv/commerce/database/schema.sql'));
        $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
    }
    if (array_diff($required, $tables) !== [] || array_diff($tables, $required) !== []) {
        throw new RuntimeException('Unexpected/partial schema. Operator review is required.');
    }
    App\Config\SchemaUpdates::apply($pdo);
    $count = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role='admin' AND is_active=1")->fetchColumn();
    if ($count === 0) {
        $email = getenv('BOOTSTRAP_ADMIN_EMAIL');
        $password = getenv('BOOTSTRAP_ADMIN_PASSWORD');
        if (!$email || !$password) {
            fwrite(STDOUT, "Schema ready. First-Admin setup is pending private operator configuration.\n");
            exit(0);
        }
        putenv('ADMIN_EMAIL=' . $email);
        putenv('ADMIN_PASSWORD=' . $password);
        putenv('ADMIN_NAME=Examination Administrator');
        require '/srv/commerce/backend/bin/create-admin.php';
        putenv('ADMIN_EMAIL');
        putenv('ADMIN_PASSWORD');
        putenv('ADMIN_NAME');
    }
    fwrite(STDOUT, "Exam database/schema/Admin preparation complete; existing accounts preserved.\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Deployment preparation failed (' . $error::class . "). Check private configuration/schema.\n");
    exit(1);
}
