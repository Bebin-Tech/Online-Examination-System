<?php

declare(strict_types=1);

namespace App\Middleware;

use App\Models\User;
use App\Services\TokenService;
use App\Utils\ApiException;
use App\Utils\Request;

final class AuthMiddleware
{
    public function __construct(private readonly User $users, private readonly TokenService $tokens)
    {
    }

    public function authenticate(Request $request): void
    {
        if (!preg_match('/^Bearer ([A-Za-z0-9_.-]+)$/iD', $request->header('Authorization'), $matches)) {
            throw new ApiException(401, 'Bearer authentication is required.', null, ['WWW-Authenticate' => 'Bearer']);
        }
        $claims = $this->tokens->decode($matches[1]);
        $user = $this->users->byId((int) $claims['sub']);
        if ($user === null || (int) $user['token_version'] !== $claims['ver'] || $user['role'] !== $claims['role']) {
            throw new ApiException(401, 'Invalid or expired access token.');
        }
        if (!(bool) $user['is_active']) {
            throw new ApiException(403, 'This account is inactive.');
        }
        $request->user = $user;
    }

    public function role(string $role): \Closure
    {
        return function (Request $request) use ($role): void {
            $this->authenticate($request);
            if ($request->user['role'] !== $role) {
                throw new ApiException(403, 'You do not have permission to perform this action.');
            }
        };
    }
}
