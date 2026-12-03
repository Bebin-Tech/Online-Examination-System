<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use App\Config\Database;
use App\Utils\Logger;
use App\Utils\PrivateStorage;

final class ResetMailQueue
{
    private const AAD = 'commerce-reset-mail-v1';

    public function __construct(
        private readonly Config $config,
        private readonly Database $database,
        private readonly MailService $mail,
        private readonly Logger $logger,
        private readonly string $requestId
    ) {
    }

    public function enqueue(?string $email, ?string $token): void
    {
        $directory = PrivateStorage::directory($this->config, 'mail-queue');
        $json = json_encode(['email' => $email, 'token' => $token, 'created_at' => time()], JSON_THROW_ON_ERROR);
        // Unknown/inactive accounts enqueue the same-size encrypted no-op job.
        $payload = str_pad($json, 1024, ' ');
        $nonce = random_bytes(12);
        $tag = '';
        $cipher = openssl_encrypt($payload, 'aes-256-gcm', $this->key(), OPENSSL_RAW_DATA, $nonce, $tag, self::AAD);
        if ($cipher === false) {
            throw new \RuntimeException('Cannot encrypt reset mail job.');
        }
        $envelope = json_encode(['version' => 1, 'nonce' => base64_encode($nonce), 'tag' => base64_encode($tag),
            'ciphertext' => base64_encode($cipher)], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
        $base = $directory . '/' . bin2hex(random_bytes(16));
        $file = fopen($base . '.tmp', 'x');
        if ($file === false) {
            throw new \RuntimeException('Cannot prepare reset mail job.');
        }
        $complete = false;
        try {
            if (fwrite($file, $envelope) !== strlen($envelope) || !fflush($file)) {
                throw new \RuntimeException('Cannot write reset mail job.');
            }
            $complete = true;
        } finally {
            fclose($file);
            if (!$complete) {
                @unlink($base . '.tmp');
            }
        }
        chmod($base . '.tmp', 0600);
        if (!rename($base . '.tmp', $base . '.job')) {
            unlink($base . '.tmp');
            throw new \RuntimeException('Cannot publish reset mail job.');
        }
    }

    public function dispatch(int $limit): array
    {
        if ($limit < 1 || $limit > 100) {
            throw new \InvalidArgumentException('Mail batch must contain 1 to 100 jobs.');
        }
        $directory = PrivateStorage::directory($this->config, 'mail-queue');
        $counts = ['processed' => 0, 'sent' => 0, 'discarded' => 0, 'retry' => 0];
        foreach (new \DirectoryIterator($directory) as $entry) {
            if ($counts['processed'] >= $limit) {
                break;
            }
            if (!$entry->isFile() || $entry->isLink() || !preg_match('/^[a-f0-9]{32}\.job$/D', $entry->getFilename())) {
                continue;
            }
            $path = $entry->getPathname();
            $file = @fopen($path, 'r+');
            if ($file === false) {
                continue;
            }
            if (!flock($file, LOCK_EX | LOCK_NB)) {
                fclose($file);
                continue;
            }
            $remove = false;
            $counts['processed']++;
            try {
                $job = $this->decode((string) fread($file, 8193));
                if ($job === null || $job['email'] === null || $job['created_at'] < time() - 3600) {
                    $counts['discarded']++;
                    $remove = true;
                } else {
                    $statement = $this->database->pdo()->prepare(
                        'SELECT u.email FROM password_reset_tokens r JOIN users u ON u.id=r.user_id '
                        . 'WHERE r.token_hash=? AND r.used_at IS NULL AND r.expires_at>UTC_TIMESTAMP(6) '
                        . 'AND u.is_active=1 AND u.email=?'
                    );
                    $statement->execute([hash('sha256', $job['token']), $job['email']]);
                    if ($statement->fetchColumn() === false) {
                        $counts['discarded']++;
                    } else {
                        $this->mail->passwordReset($job['email'], $job['token']);
                        $counts['sent']++;
                    }
                    $remove = true;
                }
            } catch (\Throwable $error) {
                $counts['retry']++;
                $this->logger->error('queued_reset_delivery_failed', $this->requestId, $error::class);
            } finally {
                if ($remove) {
                    // Mark consumed under the lock before closing, including on Windows.
                    ftruncate($file, 0);
                    fflush($file);
                }
                flock($file, LOCK_UN);
                fclose($file);
                if ($remove) {
                    @unlink($path);
                }
            }
        }
        return $counts;
    }

    private function decode(string $content): ?array
    {
        try {
            $envelope = json_decode($content, true, 8, JSON_THROW_ON_ERROR);
            if (($envelope['version'] ?? null) !== 1 || strlen($content) > 8192) {
                return null;
            }
            $nonce = base64_decode($envelope['nonce'] ?? '', true);
            $tag = base64_decode($envelope['tag'] ?? '', true);
            $cipher = base64_decode($envelope['ciphertext'] ?? '', true);
            if (
                $nonce === false || strlen($nonce) !== 12 || $tag === false
                || strlen($tag) !== 16 || $cipher === false
            ) {
                return null;
            }
            $plain = openssl_decrypt($cipher, 'aes-256-gcm', $this->key(), OPENSSL_RAW_DATA, $nonce, $tag, self::AAD);
            if ($plain === false) {
                return null;
            }
            $job = json_decode(rtrim($plain), true, 8, JSON_THROW_ON_ERROR);
            if (
                !is_array($job) || !array_key_exists('email', $job) || !array_key_exists('token', $job)
                || !is_int($job['created_at'] ?? null) || $job['created_at'] > time() + 30
            ) {
                return null;
            }
            if (($job['email'] ?? null) === null && ($job['token'] ?? null) === null) {
                return $job;
            }
            return is_string($job['email'] ?? null) && filter_var($job['email'], FILTER_VALIDATE_EMAIL)
                && is_string($job['token'] ?? null) && preg_match('/^[a-f0-9]{64}$/D', $job['token']) ? $job : null;
        } catch (\Throwable) {
            return null;
        }
    }

    private function key(): string
    {
        return hash_hmac('sha256', self::AAD, $this->config->string('JWT_SECRET'), true);
    }
}
