<?php

declare(strict_types=1);

use App\Application;
use App\Config\Config;
use Dotenv\Dotenv;

require __DIR__ . '/vendor/autoload.php';

date_default_timezone_set('UTC');
umask(0077);
Dotenv::createImmutable(__DIR__)->safeLoad();

return new Application(new Config(__DIR__), bin2hex(random_bytes(16)));
