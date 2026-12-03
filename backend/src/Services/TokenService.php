<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use App\Utils\ApiException;
use Firebase\JWT\JWT;
use Firebase\JWT\Key;
use Throwable;

final class TokenService
{
    public function __construct(private readonly Config $config)
    {
    }

    public function issue(array $user, ?int $lifetime = null): array
    {
        $now = time();
        $ttl = $lifetime ?? $this->config->integer('JWT_TTL_SECONDS', 7200, 300, 43200);
        if ($ttl < 1 || $ttl > 43200) {
            throw new \InvalidArgumentException('Token lifetime must be bounded to twelve hours.');
        }
        $claims = ['iss' => $this->config->string('JWT_ISSUER', 'commerce-examination-api'),
            'aud' => $this->config->string('JWT_AUDIENCE', 'commerce-examination-web'),
            'iat' => $now, 'nbf' => $now, 'exp' => $now + $ttl,
            'sub' => (string) $user['id'], 'role' => $user['role'],
            'ver' => (int) $user['token_version'], 'jti' => bin2hex(random_bytes(16))];
        return ['access_token' => JWT::encode($claims, $this->config->string('JWT_SECRET'), 'HS256'),
            'token_type' => 'Bearer', 'expires_in' => $ttl, 'expires_at' => gmdate('Y-m-d\TH:i:s\Z', $now + $ttl)];
    }

    public function decode(string $token): array
    {
        try {
            if (strlen($token) > 2048 || !preg_match('/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/D', $token)) {
                throw new \UnexpectedValueException('Invalid token format.');
            }
            $claims = (array) JWT::decode($token, new Key($this->config->string('JWT_SECRET'), 'HS256'));
            if (
                ($claims['iss'] ?? null) !== $this->config->string('JWT_ISSUER', 'commerce-examination-api')
                || ($claims['aud'] ?? null) !== $this->config->string('JWT_AUDIENCE', 'commerce-examination-web')
                || !is_string($claims['sub'] ?? null) || !preg_match('/^[1-9][0-9]{0,17}$/D', $claims['sub'])
                || !in_array($claims['role'] ?? null, ['student', 'admin'], true)
                || !is_int($claims['ver'] ?? null) || $claims['ver'] < 0 || $claims['ver'] > 4294967295
                || !is_int($claims['iat'] ?? null) || !is_int($claims['nbf'] ?? null) || !is_int($claims['exp'] ?? null)
                || $claims['iat'] > time() || $claims['exp'] <= $claims['iat']
                || $claims['iat'] < 0 || $claims['nbf'] !== $claims['iat']
                || $claims['exp'] - $claims['iat'] > 43200
                || !is_string($claims['jti'] ?? null) || !preg_match('/^[a-f0-9]{32}$/D', $claims['jti'])
            ) {
                throw new \UnexpectedValueException('Invalid token claims.');
            }
            return $claims;
        } catch (Throwable) {
            throw new ApiException(401, 'Invalid or expired access token.');
        }
    }
}
