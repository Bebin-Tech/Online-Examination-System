<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use App\Config\Database;
use App\Models\User;
use App\Utils\ApiException;
use App\Utils\Logger;
use PDO;
use PDOException;

final class AuthService
{
    public function __construct(
        private readonly Database $database,
        private readonly Config $config,
        private readonly User $users,
        private readonly PasswordService $passwords,
        private readonly TokenService $tokens,
        private readonly RateLimiter $limiter,
        private readonly AuditService $audit,
        private readonly MailService $mail,
        private readonly ResetMailQueue $queue,
        private readonly Logger $logger,
        private readonly string $requestId
    ) {
    }

    public function register(string $name, string $email, string $password): array
    {
        if (!$this->config->boolean('REGISTRATION_ENABLED', true)) {
            throw new ApiException(403, 'Registration is currently disabled.');
        }
        $hash = $this->passwords->hash($password);
        try {
            return $this->database->transaction(function () use ($name, $email, $hash): array {
                $id = $this->users->create($name, $email, $hash);
                $this->audit->record($id, 'auth.registered', 'user', $id);
                return ['user' => User::publicProfile($this->users->byId($id))];
            });
        } catch (PDOException $error) {
            if (($error->errorInfo[1] ?? null) === 1062) {
                throw new ApiException(
                    409,
                    'An account with this email already exists.',
                    ['email' => ['Email is already registered.']]
                );
            }
            throw $error;
        }
    }

    public function login(string $email, string $password, string $ip): array
    {
        $window = $this->config->integer('LOGIN_WINDOW_SECONDS', 900, 60, 3600);
        $lockout = $this->config->integer('LOGIN_LOCKOUT_SECONDS', 900, 60, 3600);
        $this->limiter->consume(
            'login:ip:' . $ip,
            $this->config->integer('LOGIN_IP_LIMIT', 30, 1, 1000),
            $window,
            $lockout
        );
        $this->limiter->consume(
            'login:account:' . $email,
            $this->config->integer('LOGIN_ACCOUNT_LIMIT', 5, 1, 100),
            $window,
            $lockout
        );
        $observed = $this->users->byEmail($email);
        $valid = $this->passwords->verify($password, $observed['password_hash'] ?? null);
        if (!$valid || !(bool) ($observed['is_active'] ?? false)) {
            $this->audit->record(null, 'auth.login_failed', null, null);
            throw new ApiException(401, 'Invalid email or password.');
        }
        $result = $this->database->transaction(function (PDO $pdo) use ($observed, $password): array {
            $user = $this->users->byId((int) $observed['id'], true);
            // A concurrent reset/disable must win over this previously verified password.
            if (
                $user === null || !(bool) $user['is_active'] || $user['password_hash'] !== $observed['password_hash']
                || (int) $user['token_version'] !== (int) $observed['token_version']
            ) {
                throw new ApiException(401, 'Invalid email or password.');
            }
            $hash = $this->passwords->needsRehash($user['password_hash'])
                ? $this->passwords->hash($password) : $user['password_hash'];
            $statement = $pdo->prepare(
                'UPDATE users SET password_hash = ?, last_login_at = UTC_TIMESTAMP(6) WHERE id = ?'
            );
            $statement->execute([$hash, $user['id']]);
            $this->audit->record((int) $user['id'], 'auth.logged_in', 'user', (int) $user['id']);
            return $this->session($user);
        });
        $this->limiter->clear('login:account:' . $email);
        return $result;
    }

    public function updateName(array $authenticated, string $name): array
    {
        return $this->updateProfile($authenticated, $name);
    }

    public function updateProfile(array $authenticated, ?string $name = null, ?bool $leaderboardOptIn = null): array
    {
        return $this->database->transaction(function (PDO $pdo) use ($authenticated, $name, $leaderboardOptIn): array {
            $user = $this->current($authenticated);
            $fields = [];
            if ($name !== null) {
                $statement = $pdo->prepare('UPDATE users SET name = ? WHERE id = ?');
                $statement->execute([$name, $user['id']]);
                $fields[] = 'name';
            }
            if ($leaderboardOptIn !== null) {
                if ($user['role'] !== 'student') {
                    throw new ApiException(403, 'Only students can join the leaderboard.');
                }
                $statement = $pdo->prepare('UPDATE users SET leaderboard_opt_in=? WHERE id=?');
                $statement->execute([(int) $leaderboardOptIn, $user['id']]);
                $fields[] = 'leaderboard_opt_in';
            }
            $this->audit->record(
                (int) $user['id'],
                'auth.profile_updated',
                'user',
                (int) $user['id'],
                ['fields' => $fields]
            );
            return ['user' => User::publicProfile($this->users->byId((int) $user['id']))];
        });
    }

    public function changePassword(array $authenticated, string $currentPassword, string $newPassword): array
    {
        $this->limiter->consume('change-password:user:' . $authenticated['id'], 10);
        $hash = $this->passwords->hash($newPassword);
        return $this->database->transaction(function (PDO $pdo) use ($authenticated, $currentPassword, $hash): array {
            $user = $this->current($authenticated);
            if (!$this->passwords->verify($currentPassword, $user['password_hash'])) {
                throw new ApiException(
                    422,
                    'Current password is incorrect.',
                    ['current_password' => ['Current password is incorrect.']]
                );
            }
            $this->replacePassword($pdo, (int) $user['id'], $hash);
            $this->audit->record((int) $user['id'], 'auth.password_changed', 'user', (int) $user['id']);
            return $this->session($this->users->byId((int) $user['id']));
        });
    }

    public function forgotPassword(string $email, string $ip): void
    {
        $this->limiter->consume('reset:ip:' . $ip, $this->config->integer('RESET_IP_LIMIT', 20, 1, 1000));
        $this->limiter->consume('reset:account:' . $email, $this->config->integer('RESET_ACCOUNT_LIMIT', 5, 1, 100));
        if ($this->config->string('MAIL_TRANSPORT') === 'manual') {
            // Do not claim email delivery or issue inaccessible tokens. An operator verifies identity privately.
            return;
        }
        $token = bin2hex(random_bytes(32));
        $ttl = $this->config->integer('RESET_TTL_SECONDS', 1800, 300, 3600);
        $send = $this->database->transaction(function (PDO $pdo) use ($email, $token, $ttl): bool {
            $user = $this->users->byEmail($email, true);
            if ($user === null || !(bool) $user['is_active']) {
                return false;
            }
            $statement = $pdo->prepare(
                'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP(6) WHERE user_id = ? AND used_at IS NULL'
            );
            $statement->execute([$user['id']]);
            $statement = $pdo->prepare(
                'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) '
                . 'VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(6), INTERVAL ? SECOND))'
            );
            $statement->execute([$user['id'], hash('sha256', $token), $ttl]);
            $this->audit->record((int) $user['id'], 'auth.reset_requested', 'user', (int) $user['id']);
            return true;
        });
        try {
            if ($this->config->queuedResetDelivery()) {
                $this->queue->enqueue($send ? $email : null, $send ? $token : null);
            } elseif ($send) {
                $this->mail->passwordReset($email, $token);
            }
        } catch (\Throwable $error) {
            $this->logger->error('password_reset_delivery_failed', $this->requestId, $error::class);
        }
    }

    public function resetPassword(string $token, string $newPassword, string $ip): void
    {
        $this->limiter->consume('reset-submit:ip:' . $ip, 20);
        if (!preg_match('/^[a-f0-9]{64}$/D', $token)) {
            throw new ApiException(
                422,
                'Reset token is invalid or expired.',
                ['token' => ['Request a new password reset.']]
            );
        }
        $hash = hash('sha256', $token);
        $statement = $this->database->pdo()->prepare('SELECT user_id FROM password_reset_tokens WHERE token_hash = ?');
        $statement->execute([$hash]);
        $id = $statement->fetchColumn();
        if ($id === false) {
            throw new ApiException(
                422,
                'Reset token is invalid or expired.',
                ['token' => ['Request a new password reset.']]
            );
        }
        $passwordHash = $this->passwords->hash($newPassword);
        $this->database->transaction(function (PDO $pdo) use ($id, $hash, $passwordHash): void {
            // Consistent user -> token lock order prevents races with change/forgot password.
            $user = $this->users->byId((int) $id, true);
            $statement = $pdo->prepare(
                'SELECT id FROM password_reset_tokens WHERE token_hash = ? AND user_id = ? '
                . 'AND used_at IS NULL AND expires_at > UTC_TIMESTAMP(6) FOR UPDATE'
            );
            $statement->execute([$hash, $id]);
            if ($user === null || !(bool) $user['is_active'] || $statement->fetchColumn() === false) {
                throw new ApiException(
                    422,
                    'Reset token is invalid or expired.',
                    ['token' => ['Request a new password reset.']]
                );
            }
            $this->replacePassword($pdo, (int) $id, $passwordHash);
            $this->audit->record((int) $id, 'auth.password_reset', 'user', (int) $id);
        });
    }

    private function current(array $authenticated): array
    {
        $user = $this->users->byId((int) $authenticated['id'], true);
        if (
            $user === null || !(bool) $user['is_active']
            || (int) $user['token_version'] !== (int) $authenticated['token_version']
            || $user['role'] !== $authenticated['role']
        ) {
            throw new ApiException(401, 'Your session has changed. Please log in again.');
        }
        return $user;
    }

    private function replacePassword(PDO $pdo, int $id, string $hash): void
    {
        $statement = $pdo->prepare(
            'UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?'
        );
        $statement->execute([$hash, $id]);
        $statement = $pdo->prepare(
            'UPDATE password_reset_tokens SET used_at = UTC_TIMESTAMP(6) WHERE user_id = ? AND used_at IS NULL'
        );
        $statement->execute([$id]);
    }

    private function session(array $user): array
    {
        return $this->tokens->issue($user) + ['user' => User::publicProfile($user)];
    }
}
