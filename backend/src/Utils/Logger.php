<?php

declare(strict_types=1);

namespace App\Utils;

use App\Config\Config;

final class Logger
{
    public function __construct(private readonly Config $config)
    {
    }

    public function error(string $event, string $requestId, string $exceptionClass): void
    {
        // Never log exception messages, bodies, raw URLs, addresses, or credentials.
        $this->write(['event' => $event, 'request_id' => $requestId, 'exception_class' => $exceptionClass]);
    }

    public function security(string $event, string $requestId, int $status, string $ip): void
    {
        $this->write(['event' => $event, 'request_id' => $requestId, 'status' => $status,
            'client_hash' => hash_hmac('sha256', $ip, $this->config->string('JWT_SECRET'))]);
    }

    private function write(array $fields): void
    {
        $lock = null;
        try {
            $directory = PrivateStorage::directory($this->config, 'logs');
            $lock = @fopen($directory . '/.writer.lock', 'c');
            if (!is_resource($lock) || !flock($lock, LOCK_EX)) {
                throw new \RuntimeException('Cannot lock private log.');
            }
            chmod($directory . '/.writer.lock', 0600);
            $current = $directory . '/application.log';
            $previous = $directory . '/application.previous.log';
            clearstatcache(true, $current);
            if (is_file($current) && filesize($current) >= 5242880) {
                if (is_file($previous) && !unlink($previous)) {
                    throw new \RuntimeException('Cannot rotate private log.');
                }
                if (!rename($current, $previous)) {
                    throw new \RuntimeException('Cannot rotate private log.');
                }
            }
            $line = json_encode(['time' => gmdate('c')] + $fields, JSON_THROW_ON_ERROR) . PHP_EOL;
            if (file_put_contents($current, $line, FILE_APPEND) === false) {
                throw new \RuntimeException('Cannot write private log.');
            }
            chmod($current, 0600);
        } catch (\Throwable) {
            error_log('Examination API logging failed; request ID: ' . ($fields['request_id'] ?? 'unavailable'));
        } finally {
            if (is_resource($lock)) {
                flock($lock, LOCK_UN);
                fclose($lock);
            }
        }
    }
}
