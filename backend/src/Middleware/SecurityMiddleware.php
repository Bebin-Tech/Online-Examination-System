<?php

declare(strict_types=1);

namespace App\Middleware;

use App\Utils\ApiException;
use App\Utils\Request;

final class SecurityMiddleware
{
    public static function headers(): void
    {
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header('Referrer-Policy: no-referrer');
        header('Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()');
        header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; "
            . "base-uri 'none'; form-action 'none'");
    }

    public function apply(Request $request): void
    {
        self::headers();
        if ($request->config->isProduction()) {
            if (!$request->secure()) {
                // Never redirect a credential-bearing HTTP request or trust its Host header.
                throw new ApiException(403, 'HTTPS is required.');
            }
            $age = $request->config->integer('HSTS_MAX_AGE', 31536000, 0, 63072000);
            header('Strict-Transport-Security: max-age=' . $age);
        }
        if (strlen($_SERVER['REQUEST_URI'] ?? '') > 8192) {
            throw new ApiException(414, 'Request URI is too long.');
        }
        if (strlen($request->header('Authorization')) > 2055) {
            throw new ApiException(401, 'Invalid or expired access token.');
        }
        if ($request->header('X-HTTP-Method-Override') !== '' || $request->header('X-Method-Override') !== '') {
            throw new ApiException(400, 'HTTP method override headers are not supported.');
        }
        $origin = $request->header('Origin');
        if ($origin !== '') {
            header('Vary: Origin');
            $allowed = $request->config->origins();
            if (!in_array($origin, $allowed, true)) {
                throw new ApiException(403, 'Origin is not allowed.');
            }
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Access-Control-Expose-Headers: X-Request-ID, Retry-After, Content-Disposition');
            if ($request->method() === 'OPTIONS') {
                $method = $request->header('Access-Control-Request-Method');
                if (!in_array($method, ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], true)) {
                    throw new ApiException(405, 'Preflight method is not allowed.');
                }
                $requestedHeaders = strtolower($request->header('Access-Control-Request-Headers'));
                $headers = array_filter(array_map('trim', explode(',', $requestedHeaders)));
                if (array_diff($headers, ['authorization', 'content-type']) !== []) {
                    throw new ApiException(403, 'Preflight headers are not allowed.');
                }
                header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');
                header('Access-Control-Allow-Headers: Authorization, Content-Type');
                header('Access-Control-Max-Age: 600');
            }
        }
    }
}
