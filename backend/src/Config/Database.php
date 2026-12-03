<?php

declare(strict_types=1);

namespace App\Config;

use PDO;
use Throwable;

final class Database
{
    private ?PDO $connection = null;

    public function __construct(private readonly Config $config)
    {
    }

    public function pdo(): PDO
    {
        if ($this->connection === null) {
            $host = $this->config->string('DB_HOST', '127.0.0.1');
            $name = $this->config->string('DB_DATABASE', 'online_examination');
            if (!preg_match('/^[a-zA-Z0-9_.:-]+$/D', $host) || !preg_match('/^[a-zA-Z0-9_-]+$/D', $name)) {
                throw new \InvalidArgumentException('Invalid database host or name.');
            }
            $port = $this->config->integer('DB_PORT', 3306, 1, 65535);
            $this->connection = new PDO(
                "mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4",
                $this->config->string('DB_USERNAME', 'exam_app'),
                $this->config->string('DB_PASSWORD'),
                [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
                    PDO::ATTR_EMULATE_PREPARES => false, PDO::ATTR_STRINGIFY_FETCHES => false]
            );
            $this->connection->exec("SET SESSION time_zone = '+00:00'");
            $this->connection->exec(
                "SET SESSION sql_mode = 'STRICT_TRANS_TABLES,ONLY_FULL_GROUP_BY,"
                . "ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'"
            );
        }
        return $this->connection;
    }

    public function transaction(callable $work): mixed
    {
        $pdo = $this->pdo();
        $pdo->beginTransaction();
        try {
            $result = $work($pdo);
            $pdo->commit();
            return $result;
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $error;
        }
    }
}
