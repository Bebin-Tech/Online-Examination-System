<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Database;
use App\Models\User;
use App\Utils\ApiException;
use App\Utils\Clock;
use App\Utils\Query;
use PDO;

final class AdminDirectoryService
{
    public function __construct(
        private readonly Database $database,
        private readonly AdminGuard $guard,
        private readonly AdminAuthoringService $authoring,
        private readonly User $users,
        private readonly AuditService $audit
    ) {
    }

    public function exams(array $query): array
    {
        $conditions = ['deleted_at IS NULL'];
        $bindings = [];
        $filters = ['status' => ['draft', 'published', 'archived'], 'is_active' => ['true', 'false', '1', '0']];
        foreach ($filters as $key => $values) {
            $value = Query::choice($query, $key, $values);
            if ($value !== null) {
                $conditions[] = $key . '=?';
                $bindings[] = $key === 'status' ? $value : (int) in_array($value, ['true', '1'], true);
            }
        }
        $search = Query::search($query);
        if ($search !== null) {
            $conditions[] = 'title LIKE ? ESCAPE \'=\'';
            $bindings[] = $search;
        }
        $page = $this->page('exams', $conditions, $bindings, $query, '*');
        $page['items'] = array_map([$this->authoring, 'presentExam'], $page['items']);
        return $page;
    }

    public function questions(array $query): array
    {
        $conditions = ['q.deleted_at IS NULL', 'e.deleted_at IS NULL'];
        $bindings = [];
        if (isset($query['exam_id'])) {
            $conditions[] = 'q.exam_id=?';
            $bindings[] = Query::number($query, 'exam_id', 1, 999999999);
        }
        foreach (['subject' => Query::SUBJECTS, 'difficulty' => ['easy', 'medium', 'hard']] as $key => $choices) {
            $value = Query::choice($query, $key, $choices);
            if ($value !== null) {
                $conditions[] = 'q.' . $key . '=?';
                $bindings[] = $value;
            }
        }
        $search = Query::search($query);
        if ($search !== null) {
            $conditions[] = 'q.prompt LIKE ? ESCAPE \'=\'';
            $bindings[] = $search;
        }
        $page = $this->page(
            'questions q JOIN exams e ON e.id=q.exam_id',
            $conditions,
            $bindings,
            $query,
            'q.id',
            'q.id'
        );
        $page['items'] = array_map(
            fn (array $row): array => $this->authoring->question((int) $row['id']),
            $page['items']
        );
        return $page;
    }

    public function students(array $query): array
    {
        $conditions = ['role=\'student\''];
        $bindings = [];
        $active = Query::choice($query, 'is_active', ['true', 'false', '1', '0']);
        if ($active !== null) {
            $conditions[] = 'is_active=?';
            $bindings[] = (int) in_array($active, ['true', '1'], true);
        }
        $search = Query::search($query);
        if ($search !== null) {
            $conditions[] = '(name LIKE ? ESCAPE \'=\' OR email LIKE ? ESCAPE \'=\')';
            array_push($bindings, $search, $search);
        }
        $page = $this->page(
            'users',
            $conditions,
            $bindings,
            $query,
            'id,name,email,role,is_active,created_at'
        );
        $page['items'] = array_map([User::class, 'publicProfile'], $page['items']);
        return $page;
    }

    public function activate(array $actor, int $id, bool $active, string $reason): array
    {
        return $this->guard->transaction($actor, function (PDO $pdo) use ($actor, $id, $active, $reason): array {
            $student = $this->users->byId($id, true);
            if ($student === null || $student['role'] !== 'student') {
                throw new ApiException(404, 'Student not found.');
            }
            if ((bool) $student['is_active'] !== $active) {
                $statement = $pdo->prepare('UPDATE users SET is_active=?,token_version=token_version+1 WHERE id=?');
                $statement->execute([(int) $active, $id]);
                if (!$active) {
                    $statement = $pdo->prepare(
                        'UPDATE password_reset_tokens SET used_at=UTC_TIMESTAMP(6) WHERE user_id=? AND used_at IS NULL'
                    );
                    $statement->execute([$id]);
                }
                $this->audit->record(
                    (int) $actor['id'],
                    $active ? 'student.activated' : 'student.deactivated',
                    'user',
                    $id,
                    ['reason' => $reason]
                );
            }
            return ['user' => User::publicProfile($this->users->byId($id))];
        });
    }

    public function audits(array $query): array
    {
        $conditions = ['1=1'];
        $bindings = [];
        if (isset($query['actor_id'])) {
            $conditions[] = 'actor_id=?';
            $bindings[] = Query::number($query, 'actor_id', 1, 999999999);
        }
        $page = $this->page(
            'audit_logs',
            $conditions,
            $bindings,
            $query,
            'id,actor_id,action,entity_type,entity_id,metadata,request_id,created_at'
        );
        foreach ($page['items'] as &$item) {
            $item['id'] = (int) $item['id'];
            $item['actor_id'] = $item['actor_id'] === null ? null : (int) $item['actor_id'];
            $item['entity_id'] = $item['entity_id'] === null ? null : (int) $item['entity_id'];
            $item['metadata'] = $item['metadata'] === null ? null
                : json_decode($item['metadata'], true, 32, JSON_THROW_ON_ERROR);
            $item['created_at'] = Clock::iso($item['created_at']);
        }
        unset($item);
        return $page;
    }

    private function page(
        string $from,
        array $conditions,
        array $bindings,
        array $query,
        string $columns,
        string $order = 'id'
    ): array {
        // All SQL identifiers are internal constants; query values are always bound.
        $sql = ' FROM ' . $from . ' WHERE ' . implode(' AND ', $conditions);
        $statement = $this->database->pdo()->prepare('SELECT COUNT(*)' . $sql);
        $statement->execute($bindings);
        $total = (int) $statement->fetchColumn();
        $page = Query::number($query, 'page', 1, 10000);
        $perPage = Query::number($query, 'per_page', 20, 100);
        $statement = $this->database->pdo()->prepare(
            'SELECT ' . $columns . $sql . ' ORDER BY ' . $order . ' DESC LIMIT ? OFFSET ?'
        );
        foreach ($bindings as $index => $value) {
            $statement->bindValue($index + 1, $value, is_int($value) ? PDO::PARAM_INT : PDO::PARAM_STR);
        }
        $statement->bindValue(count($bindings) + 1, $perPage, PDO::PARAM_INT);
        $statement->bindValue(count($bindings) + 2, ($page - 1) * $perPage, PDO::PARAM_INT);
        $statement->execute();
        return ['items' => $statement->fetchAll(), 'pagination' => Query::pagination($page, $perPage, $total)];
    }
}
