<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use App\Utils\ApiException;
use App\Utils\Validator;

final class AttemptIntegrityService
{
    public const TYPES = ['tab_hidden', 'fullscreen_exit', 'copy_blocked', 'paste_blocked', 'context_menu_blocked'];
    public const LIMIT = 2000;

    public function __construct(private readonly Database $database)
    {
    }

    public static function validate(array $data): array
    {
        Validator::only($data, ['events']);
        if (!is_array($data['events'] ?? null) || count($data['events']) < 1 || count($data['events']) > 25) {
            Validator::fail(['events' => ['Send between 1 and 25 events.']]);
        }
        $events = [];
        $seen = [];
        foreach ($data['events'] as $row) {
            if (!$row instanceof \stdClass) {
                Validator::fail(['events' => ['Each event must be an object.']]);
            }
            $row = (array) $row;
            Validator::only($row, ['client_event_id', 'event_type']);
            $id = $row['client_event_id'] ?? null;
            if (
                !is_string($id)
                || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D', $id)
                || isset($seen[$id]) || !in_array($row['event_type'] ?? null, self::TYPES, true)
            ) {
                Validator::fail(['events' => ['Use distinct lowercase UUID v4 event IDs and a supported event type.']]);
            }
            $seen[$id] = true;
            $events[] = $row;
        }
        return $events;
    }

    // Called only inside AttemptService's user + owned-attempt row-lock transaction.
    public function record(array $attempt, string $now, array $events): array|ApiException
    {
        $pdo = $this->database->pdo();
        $existing = $pdo->prepare('SELECT event_type FROM attempt_events WHERE attempt_id=? AND client_event_id=?');
        $new = [];
        foreach ($events as $event) {
            $existing->execute([$attempt['id'], $event['client_event_id']]);
            $type = $existing->fetchColumn();
            if ($type !== false && $type !== $event['event_type']) {
                return new ApiException(409, 'An event ID cannot be reused for a different event type.');
            }
            if ($type === false) {
                $new[] = $event;
            }
        }
        if ($new !== [] && $attempt['status'] !== 'in_progress') {
            return new ApiException(409, 'This attempt is finalized; new events cannot be recorded.');
        }
        $summary = $this->summary((int) $attempt['id']);
        if ($summary['total_events'] + count($new) > self::LIMIT) {
            return new ApiException(409, 'The event limit for this attempt has been reached.');
        }
        $insert = $pdo->prepare(
            'INSERT INTO attempt_events (attempt_id,client_event_id,event_type,occurred_at) VALUES (?,?,?,?)'
        );
        foreach ($new as $event) {
            // Receipt time is server-owned. Clipboard content and client timestamps are never accepted.
            $insert->execute([$attempt['id'], $event['client_event_id'], $event['event_type'], $now]);
        }
        return $this->summary((int) $attempt['id'])
            + ['accepted_event_ids' => array_column($events, 'client_event_id')];
    }

    public function summary(int $id): array
    {
        $statement = $this->database->pdo()->prepare(
            'SELECT event_type,COUNT(*) AS total FROM attempt_events WHERE attempt_id=? GROUP BY event_type'
        );
        $statement->execute([$id]);
        $counts = array_fill_keys(self::TYPES, 0);
        foreach ($statement->fetchAll() as $row) {
            $counts[$row['event_type']] = (int) $row['total'];
        }
        return ['attempt_id' => $id, 'counts' => $counts, 'total_events' => array_sum($counts),
            'warning_count' => $counts['tab_hidden'] + $counts['fullscreen_exit'], 'event_limit' => self::LIMIT];
    }
}
