<?php

declare(strict_types=1);

namespace App\Config;

use InvalidArgumentException;
use App\Utils\Network;

final class Config
{
    public function __construct(public readonly string $root)
    {
        if (!in_array($this->string('APP_ENV', 'local'), ['local', 'testing', 'production'], true)) {
            throw new InvalidArgumentException('APP_ENV must be local, testing, or production.');
        }
        if (strlen($this->string('JWT_SECRET')) < 32) {
            throw new InvalidArgumentException(
                'JWT_SECRET must contain at least 32 random bytes. Run bin/init-env.php.'
            );
        }
        if (strlen($this->string('JWT_SECRET')) > 512 || preg_match('/[\x00-\x20\x7F]/', $this->string('JWT_SECRET'))) {
            throw new InvalidArgumentException('JWT_SECRET must be a bounded secret without whitespace/controls.');
        }
        if (
            $this->isProduction() && (!preg_match('/^[a-fA-F0-9]{64}$/D', $this->string('JWT_SECRET'))
            || count(array_unique(str_split(strtolower($this->string('JWT_SECRET'))))) < 8)
        ) {
            throw new InvalidArgumentException('Production JWT_SECRET must be generated as 32 random bytes in hex.');
        }
        foreach (['JWT_ISSUER', 'JWT_AUDIENCE'] as $claim) {
            $default = $claim === 'JWT_ISSUER' ? 'commerce-examination-api' : 'commerce-examination-web';
            $value = $this->string($claim, $default);
            if ($value === '' || strlen($value) > 200 || preg_match('/[\x00-\x20\x7F]/', $value)) {
                throw new InvalidArgumentException('Invalid JWT issuer/audience configuration.');
            }
        }
        $base = $this->string('API_BASE_PATH', '/api/v1');
        if (!preg_match('~^/[a-zA-Z0-9/_-]+$~D', $base) || str_ends_with($base, '/')) {
            throw new InvalidArgumentException('Invalid API_BASE_PATH.');
        }
        $url = $this->string('FRONTEND_URL', 'http://localhost:5173');
        $parts = parse_url($url);
        if (
            !is_array($parts) || !isset($parts['host'], $parts['scheme'])
            || !in_array($parts['scheme'], ['http', 'https'], true)
            || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])
        ) {
            throw new InvalidArgumentException('FRONTEND_URL must be a trusted absolute HTTP(S) URL.');
        }
        $transport = $this->string('MAIL_TRANSPORT', 'file');
        if (!in_array($transport, ['file', 'smtp', 'resend', 'brevo', 'manual'], true)) {
            throw new InvalidArgumentException('MAIL_TRANSPORT must be file, smtp, resend, brevo, or manual.');
        }
        if ($this->isProduction() && ($transport === 'file' || $parts['scheme'] !== 'https')) {
            throw new InvalidArgumentException(
                'Production requires supported password recovery and an HTTPS frontend URL.'
            );
        }
        if ($transport === 'smtp' && $this->string('SMTP_HOST') === '') {
            throw new InvalidArgumentException('SMTP_HOST is required for SMTP delivery.');
        }
        if (
            $transport === 'resend'
            && !preg_match('/^re_[a-zA-Z0-9_-]{16,256}$/D', $this->string('RESEND_API_KEY'))
        ) {
            throw new InvalidArgumentException('Configure a valid private RESEND_API_KEY for HTTPS mail.');
        }
        if ($transport === 'brevo' && !preg_match('/^[a-zA-Z0-9_-]{32,512}$/D', $this->string('BREVO_API_KEY'))) {
            throw new InvalidArgumentException('Configure a valid private BREVO_API_KEY for HTTPS mail.');
        }
        if (!in_array($this->string('SMTP_ENCRYPTION', 'tls'), ['tls', 'smtps'], true)) {
            throw new InvalidArgumentException('SMTP_ENCRYPTION must be tls or smtps.');
        }
        if (!filter_var($this->string('MAIL_FROM_ADDRESS', 'no-reply@example.test'), FILTER_VALIDATE_EMAIL)) {
            throw new InvalidArgumentException('MAIL_FROM_ADDRESS must be valid.');
        }
        foreach ($this->origins() as $origin) {
            $parsed = parse_url($origin);
            if (
                !is_array($parsed) || !isset($parsed['scheme'], $parsed['host'])
                || !in_array($parsed['scheme'], ['http', 'https'], true)
                || array_diff(array_keys($parsed), ['scheme', 'host', 'port']) !== []
                || preg_match('/[\x00-\x20\x7F]/', $origin)
                || ($this->isProduction() && $parsed['scheme'] !== 'https')
            ) {
                throw new InvalidArgumentException(
                    'CORS_ORIGINS must contain exact HTTP(S) origins; production requires HTTPS.'
                );
            }
        }
        foreach ($this->trustedProxies() as $range) {
            if (!Network::validRange($range) || str_ends_with($range, '/0')) {
                throw new InvalidArgumentException(
                    'TRUSTED_PROXIES must contain explicit IP/CIDR ranges, never every address.'
                );
            }
        }
        $delivery = $this->string('RESET_DELIVERY', 'auto');
        if (
            !in_array($delivery, ['auto', 'queued', 'immediate'], true)
            || ($this->isProduction() && $delivery === 'immediate')
        ) {
            throw new InvalidArgumentException('Invalid RESET_DELIVERY; production requires queued delivery.');
        }
        foreach (
            [
            'LOGIN_ACCOUNT_LIMIT' => [5, 1, 100], 'LOGIN_IP_LIMIT' => [30, 1, 1000],
            'LOGIN_WINDOW_SECONDS' => [900, 60, 3600], 'LOGIN_LOCKOUT_SECONDS' => [900, 60, 3600],
            'REGISTER_IP_LIMIT' => [10, 1, 1000], 'RESET_IP_LIMIT' => [20, 1, 1000],
            'RESET_ACCOUNT_LIMIT' => [5, 1, 100], 'RESET_TTL_SECONDS' => [1800, 300, 3600],
            'API_IP_LIMIT' => [1200, 10, 100000], 'AUTH_IP_LIMIT' => [60, 5, 10000],
            'HSTS_MAX_AGE' => [31536000, 0, 63072000], 'SMTP_PORT' => [587, 1, 65535],
            ] as $key => [$default, $minimum, $maximum]
        ) {
            $this->integer($key, $default, $minimum, $maximum);
        }
        $this->integer('DB_PORT', 3306, 1, 65535);
        $this->integer('JWT_TTL_SECONDS', 7200, 300, 43200);
        $this->integer('JSON_MAX_BYTES', 65536, 1024, 1048576);
        $this->boolean('REGISTRATION_ENABLED', true);
        $this->integer('ANSWER_GRACE_SECONDS', 5, 0, 30);
        $this->storageRoot();
    }

    public function string(string $key, string $default = ''): string
    {
        $value = $_ENV[$key] ?? $_SERVER[$key] ?? getenv($key);
        return $value === false || $value === null ? $default : (string) $value;
    }

    public function integer(string $key, int $default, int $min = 1, int $max = 86400): int
    {
        $value = $this->string($key, (string) $default);
        if (!ctype_digit($value) || (int) $value < $min || (int) $value > $max) {
            throw new InvalidArgumentException("Invalid integer configuration: {$key}.");
        }
        return (int) $value;
    }

    public function boolean(string $key, bool $default): bool
    {
        $value = filter_var(
            $this->string($key, $default ? 'true' : 'false'),
            FILTER_VALIDATE_BOOLEAN,
            FILTER_NULL_ON_FAILURE
        );
        if ($value === null) {
            throw new InvalidArgumentException("Invalid boolean configuration: {$key}.");
        }
        return $value;
    }

    public function isProduction(): bool
    {
        return $this->string('APP_ENV', 'local') === 'production';
    }

    public function origins(): array
    {
        return array_values(array_filter(array_map('trim', explode(',', $this->string(
            'CORS_ORIGINS',
            'http://localhost:5173,http://127.0.0.1:5173'
        ))), static fn (string $value): bool => $value !== ''));
    }

    public function trustedProxies(): array
    {
        return array_values(array_filter(array_map('trim', explode(',', $this->string('TRUSTED_PROXIES')))));
    }

    public function queuedResetDelivery(): bool
    {
        return $this->string('RESET_DELIVERY', 'auto') === 'queued'
            || ($this->string('RESET_DELIVERY', 'auto') === 'auto' && $this->isProduction());
    }

    public function storageRoot(): string
    {
        $path = str_replace('\\', '/', $this->string('STORAGE_PATH', $this->root . '/storage'));
        if ($path === '') {
            $path = str_replace('\\', '/', $this->root . '/storage');
        }
        if (
            !preg_match('~^(?:[a-zA-Z]:/|/)[^\x00-\x1F]*$~D', $path)
            || preg_match('~(?:^|/)\.{1,2}(?:/|$)~', $path) || preg_match('~^(?:[a-zA-Z]:)?/+$~D', $path)
        ) {
            throw new InvalidArgumentException('STORAGE_PATH must be an absolute, private local directory.');
        }
        $resolved = str_replace('\\', '/', realpath($path) ?: $path);
        $public = strtolower(str_replace('\\', '/', $this->root . '/public'));
        if (
            strtolower(rtrim($resolved, '/')) === $public
            || str_starts_with(strtolower($resolved), $public . '/')
        ) {
            throw new InvalidArgumentException('STORAGE_PATH cannot be inside the public document root.');
        }
        return rtrim($path, '/');
    }
}
