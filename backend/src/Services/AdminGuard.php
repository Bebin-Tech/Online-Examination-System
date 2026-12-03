<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use App\Models\User;
use App\Utils\ApiException;

final class AdminGuard
{
    public function __construct(private readonly Database $database, private readonly User $users)
    {
    }

    public function transaction(array $authenticated, callable $operation): mixed
    {
        return $this->database->transaction(function (\PDO $pdo) use ($authenticated, $operation): mixed {
            $user = $this->users->byId((int) $authenticated['id'], true);
            if (
                $user === null || !(bool) $user['is_active'] || $user['role'] !== 'admin'
                || (int) $user['token_version'] !== (int) $authenticated['token_version']
            ) {
                throw new ApiException(401, 'Your administrative session has changed. Please log in again.');
            }
            return $operation($pdo, $user);
        });
    }
}
