<?php

declare(strict_types=1);

namespace App\Config;

use PDO;
use RuntimeException;

final class SchemaUpdates
{
    public static function apply(PDO $pdo): void
    {
        $database = (string) $pdo->query('SELECT DATABASE()')->fetchColumn();
        $lock = 'commerce-schema-' . substr(hash('sha256', $database), 0, 32);
        $acquire = $pdo->prepare('SELECT GET_LOCK(?,15)');
        $acquire->execute([$lock]);
        if ((int) $acquire->fetchColumn() !== 1) {
            throw new RuntimeException('Another schema update is running.');
        }
        try {
            $column = $pdo->query("SELECT COLUMN_TYPE,IS_NULLABLE,COLUMN_DEFAULT FROM information_schema.COLUMNS "
                . "WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='leaderboard_opt_in'")->fetch();
            if ($column) {
                if (
                    $column['COLUMN_TYPE'] !== 'tinyint unsigned' || $column['IS_NULLABLE'] !== 'NO'
                    || (string) $column['COLUMN_DEFAULT'] !== '0'
                ) {
                    throw new RuntimeException('Unexpected leaderboard preference schema; operator review required.');
                }
                return;
            }
            $active = (int) $pdo->query(
                "SELECT COUNT(*) FROM attempts WHERE status='in_progress' AND deadline_at>UTC_TIMESTAMP(6)"
            )->fetchColumn();
            if ($active !== 0) {
                throw new RuntimeException('Wait for active exams to finish before applying this schema update.');
            }
            // Additive atomic MySQL 8 DDL. Existing students stay opted out; grades and answers are untouched.
            $pdo->exec('ALTER TABLE users ADD COLUMN leaderboard_opt_in TINYINT UNSIGNED NOT NULL DEFAULT 0,'
                . ' ADD CONSTRAINT chk_users_leaderboard CHECK (leaderboard_opt_in IN (0,1))');
        } finally {
            $release = $pdo->prepare('SELECT RELEASE_LOCK(?)');
            $release->execute([$lock]);
        }
    }
}
