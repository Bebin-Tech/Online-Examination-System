<?php

declare(strict_types=1);

use App\Utils\Validator;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

try {
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $email = Validator::email(getenv('ADMIN_EMAIL') ?: readline('Admin email: '));
    $name = Validator::name(getenv('ADMIN_NAME') ?: readline('Admin name: '));
    $password = getenv('ADMIN_PASSWORD');
    if ($password === false || $password === '') {
        if (PHP_OS_FAMILY === 'Windows') {
            throw new RuntimeException(
                'Set ADMIN_PASSWORD using a hidden terminal prompt; see backend/README.md.'
            );
        }
        if (!function_exists('shell_exec') || !function_exists('system') || !stream_isatty(STDIN)) {
            throw new RuntimeException('Provide ADMIN_PASSWORD through the process environment.');
        }
        $mode = shell_exec('stty -g');
        if (!is_string($mode) || !preg_match('/^[a-f0-9:]+\s*$/iD', $mode)) {
            throw new RuntimeException('Cannot configure a hidden password prompt; use ADMIN_PASSWORD.');
        }
        fwrite(STDOUT, 'Admin password (12+ characters, at most 72 bytes): ');
        system('stty -echo');
        try {
            $password = rtrim((string) fgets(STDIN), "\r\n");
        } finally {
            system('stty ' . trim($mode));
            fwrite(STDOUT, "\n");
        }
    }
    $password = Validator::password(['password' => $password, 'password_confirmation' => $password]);
    $hash = $application->passwords->hash($password);
    $id = $application->database->transaction(function () use ($application, $name, $email, $hash): int {
        if ($application->users->byEmail($email) !== null) {
            throw new RuntimeException('Email already exists; existing Students are never promoted implicitly.');
        }
        $id = $application->users->create($name, $email, $hash, 'admin');
        $application->audit->record($id, 'admin.bootstrapped', 'user', $id);
        return $id;
    });
    fwrite(STDOUT, "Admin created (ID {$id}). Log in using the configured email and password.\n");
} catch (Throwable $error) {
    if ($error instanceof \PDOException) {
        fwrite(STDERR, "Database operation failed. Check connection settings and email uniqueness.\n");
    } else {
        fwrite(STDERR, $error->getMessage() . "\n");
    }
    exit(1);
}
