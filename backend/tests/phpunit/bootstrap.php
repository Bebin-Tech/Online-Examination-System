<?php

declare(strict_types=1);

// Unit tests intentionally do not load bootstrap.php/.env or open any database connection.
require dirname(__DIR__, 2) . '/vendor/autoload.php';
require __DIR__ . '/Fixtures/CommerceSnapshot.php';
date_default_timezone_set('UTC');
