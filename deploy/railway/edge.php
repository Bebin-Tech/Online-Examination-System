<?php

declare(strict_types=1);

// Railway-only adapter: the isolated private environment is a trust boundary.
// Use only HTTP edge ingress, no TCP proxy and no untrusted private workloads.
// Railway documents HTTPS, client IP and original-host headers from its edge.
return static function (array $server, array $environment): ?array {
    if (
        ($environment['RAILWAY_EDGE_TRUST'] ?? '') !== '1'
        || !preg_match('/^[a-f0-9-]{36}$/iD', $environment['RAILWAY_ENVIRONMENT_ID'] ?? '')
    ) {
        return null;
    }
    $url = parse_url($environment['PUBLIC_API_ORIGIN'] ?? '');
    if (
        !is_array($url) || ($url['scheme'] ?? '') !== 'https' || empty($url['host'])
        || array_diff(array_keys($url), ['scheme', 'host']) !== []
        || !preg_match('/^[a-z0-9.-]+$/iD', $url['host'])
    ) {
        return null;
    }
    $health = ($server['HTTP_HOST'] ?? '') === 'healthcheck.railway.app'
        && ($server['REQUEST_METHOD'] ?? '') === 'GET'
        && ($server['REQUEST_URI'] ?? '') === '/api/v1/health';
    if (!$health) {
        $client = $server['HTTP_X_REAL_IP'] ?? '';
        if (
            ($server['HTTP_X_FORWARDED_PROTO'] ?? '') !== 'https'
            || strtolower($server['HTTP_X_FORWARDED_HOST'] ?? '') !== strtolower($url['host'])
            || filter_var($client, FILTER_VALIDATE_IP) === false
        ) {
            return null;
        }
        $server['REMOTE_ADDR'] = $client;
    }
    // Promote validated platform context; the general API still trusts no arbitrary proxies.
    $server['HTTPS'] = 'on';
    $server['SERVER_PORT'] = '443';
    unset($server['HTTP_X_FORWARDED_FOR'], $server['HTTP_X_FORWARDED_PROTO'], $server['HTTP_X_FORWARDED_HOST']);
    return $server;
};
