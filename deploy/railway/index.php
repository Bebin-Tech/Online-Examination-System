<?php

declare(strict_types=1);

$adapt = require '/srv/commerce/platform/edge.php';
$environment = [];
foreach (['RAILWAY_EDGE_TRUST', 'RAILWAY_ENVIRONMENT_ID', 'PUBLIC_API_ORIGIN'] as $key) {
    $environment[$key] = (string) getenv($key);
}
$context = $adapt($_SERVER, $environment);
if ($context === null) {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
    echo json_encode(['success' => false, 'data' => null, 'message' => 'Trusted HTTPS ingress is required.',
        'errors' => (object) []]);
    exit;
}
$_SERVER = $context;
require '/srv/commerce/backend/public/index.php';
