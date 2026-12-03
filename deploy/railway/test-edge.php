<?php

declare(strict_types=1);

$adapt = require __DIR__ . '/edge.php';
$environment = ['RAILWAY_EDGE_TRUST' => '1', 'RAILWAY_ENVIRONMENT_ID' => '11111111-2222-3333-4444-555555555555',
    'PUBLIC_API_ORIGIN' => 'https://commerce-api.up.railway.app'];
$server = ['HTTP_HOST' => 'commerce-api.up.railway.app', 'REQUEST_METHOD' => 'POST',
    'REQUEST_URI' => '/api/v1/auth/login', 'HTTP_X_FORWARDED_PROTO' => 'https',
    'HTTP_X_FORWARDED_HOST' => 'commerce-api.up.railway.app', 'HTTP_X_REAL_IP' => '203.0.113.7',
    'REMOTE_ADDR' => '100.64.0.1', 'HTTP_X_FORWARDED_FOR' => '1.2.3.4'];
$checks = 0;
$check = static function (bool $ok) use (&$checks): void {
    if (!$ok) {
        throw new RuntimeException('Railway ingress regression failed.');
    }
    $checks++;
};
$context = $adapt($server, $environment);
$check($context !== null && $context['HTTPS'] === 'on' && $context['REMOTE_ADDR'] === '203.0.113.7');
$check(!isset($context['HTTP_X_FORWARDED_FOR']));
foreach (['http', '', 'https,http'] as $protocol) {
    $check($adapt(array_replace($server, ['HTTP_X_FORWARDED_PROTO' => $protocol]), $environment) === null);
}
$check($adapt($server, array_replace($environment, ['RAILWAY_EDGE_TRUST' => '0'])) === null);
$check($adapt($server, array_replace($environment, ['RAILWAY_ENVIRONMENT_ID' => ''])) === null);
$check($adapt($server, array_replace($environment, ['PUBLIC_API_ORIGIN' => 'http://insecure.test'])) === null);
$check($adapt(array_replace($server, ['HTTP_X_FORWARDED_HOST' => 'attacker.test']), $environment) === null);
$check($adapt(array_replace($server, ['HTTP_X_REAL_IP' => 'not-an-ip']), $environment) === null);
$health = ['HTTP_HOST' => 'healthcheck.railway.app', 'REQUEST_METHOD' => 'GET', 'REQUEST_URI' => '/api/v1/health'];
$check($adapt($health, $environment) !== null);
$check($adapt(array_replace($health, ['REQUEST_URI' => '/api/v1/auth/me']), $environment) === null);
$check($adapt(array_replace($health, ['REQUEST_METHOD' => 'POST']), $environment) === null);
fwrite(STDOUT, "Railway ingress: {$checks} checks passed.\n");
