<?php

declare(strict_types=1);

// All development requests go through this router; never serve arbitrary source files.
ini_set('display_errors', '0');
header_remove('X-Powered-By');
// Baseline headers also cover missing dependencies and configuration failures.
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
try {
    $application = require dirname(__DIR__) . '/bootstrap.php';
    $application->handle();
} catch (Throwable $error) {
    $requestId = bin2hex(random_bytes(16));
    error_log('Examination API bootstrap failed [' . $requestId . '] ' . $error::class);
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('X-Request-ID: ' . $requestId);
    echo json_encode(['success' => false, 'data' => null,
        'message' => 'Service is not configured or temporarily unavailable.', 'errors' => null]);
}
