<?php

declare(strict_types=1);

use App\Utils\Validator;

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
try {
    if (($argv[1] ?? '') !== '--identity-verified' || count($argv) !== 2) {
        throw new RuntimeException('Verify the account owner privately, then pass --identity-verified.');
    }
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $email = Validator::email(getenv('RECOVERY_EMAIL') ?: readline('Verified account email: '));
    $reason = trim(getenv('RECOVERY_REASON') ?: readline('Identity verification reference (no personal documents): '));
    if (strlen($reason) < 10 || strlen($reason) > 200 || preg_match('/[\x00-\x1F\x7F]/', $reason)) {
        throw new RuntimeException('Provide a verification reference between 10 and 200 characters.');
    }
    $token = bin2hex(random_bytes(32));
    $ttl = $application->config->integer('RESET_TTL_SECONDS', 1800, 300, 3600);
    $application->database->transaction(function (PDO $pdo) use ($application, $email, $reason, $token, $ttl): void {
        $user = $application->users->byEmail($email, true);
        if ($user === null || !(bool) $user['is_active']) {
            throw new RuntimeException('No active account found.');
        }
        $statement = $pdo->prepare(
            'UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP(6) WHERE user_id=? AND used_at IS NULL'
        );
        $statement->execute([$user['id']]);
        $statement = $pdo->prepare(
            'INSERT INTO password_reset_tokens (user_id,token_hash,expires_at) '
            . 'VALUES (?,?,DATE_ADD(UTC_TIMESTAMP(6),INTERVAL ? SECOND))'
        );
        $statement->execute([$user['id'], hash('sha256', $token), $ttl]);
        $application->audit->record(
            null,
            'auth.operator_reset_issued',
            'user',
            (int) $user['id'],
            ['reference' => $reason]
        );
    });
    // This is the one deliberate secret output, only in the operator's private interactive terminal.
    // Never run this command through public CI logs or paste its output into chat.
    fwrite(STDOUT, "Private single-use reset link (share only with the verified account owner):\n");
    fwrite(STDOUT, rtrim($application->config->string('FRONTEND_URL'), '/') . '/reset-password#token=' . $token . "\n");
} catch (Throwable $error) {
    fwrite(STDERR, 'Operator recovery failed (' . $error::class . "). Check private configuration/account state.\n");
    exit(1);
}
