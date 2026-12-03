<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Config\Database;
use App\Utils\Response;

final class HealthController
{
    public function __construct(private readonly Database $database)
    {
    }

    public function show(): Response
    {
        try {
            $this->database->pdo()->query('SELECT 1')->fetchColumn();
            return new Response(['status' => 'ready', 'server_now' => gmdate('Y-m-d\TH:i:s\Z')]);
        } catch (\Throwable) {
            return new Response(['status' => 'unavailable'], 'Service temporarily unavailable.', 503);
        }
    }
}
