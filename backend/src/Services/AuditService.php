<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Database;

final class AuditService
{
    public function __construct(private readonly Database $database, private readonly string $requestId)
    {
    }

    public function record(
        ?int $actorId,
        string $action,
        ?string $entityType,
        ?int $entityId,
        array $metadata = []
    ): void {
        $statement = $this->database->pdo()->prepare(
            'INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata, request_id) '
            . 'VALUES (?, ?, ?, ?, ?, ?)'
        );
        $statement->execute([$actorId, $action, $entityType, $entityId,
            json_encode($metadata, JSON_THROW_ON_ERROR), $this->requestId]);
    }
}
