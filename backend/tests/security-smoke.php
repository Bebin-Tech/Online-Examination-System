<?php

declare(strict_types=1);

use App\Config\Config;
use App\Services\ResultsExportService;
use App\Services\TokenService;
use App\Utils\ApiException;
use App\Utils\Network;
use App\Utils\Request;
use App\Utils\Validator;
use App\Utils\Logger;
use App\Utils\PrivateStorage;
use Firebase\JWT\JWT;

require dirname(__DIR__) . '/vendor/autoload.php';

$count = 0;
$check = static function (bool $condition, string $label) use (&$count): void {
    if (!$condition) {
        throw new RuntimeException($label);
    }
    $count++;
    fwrite(STDOUT, "PASS: {$label}\n");
};
$baseline = ['APP_ENV' => 'testing', 'JWT_SECRET' => bin2hex(random_bytes(32)),
    'JWT_ISSUER' => 'commerce-examination-api', 'JWT_AUDIENCE' => 'commerce-examination-web',
    'JWT_TTL_SECONDS' => '7200', 'FRONTEND_URL' => 'http://localhost:5173',
    'CORS_ORIGINS' => 'http://localhost:5173', 'MAIL_TRANSPORT' => 'file',
    'MAIL_FROM_ADDRESS' => 'no-reply@example.test', 'SMTP_HOST' => '', 'SMTP_PORT' => '587',
    'SMTP_ENCRYPTION' => 'tls', 'TRUSTED_PROXIES' => '', 'RESET_DELIVERY' => 'auto', 'STORAGE_PATH' => '',
    'LOGIN_ACCOUNT_LIMIT' => '5', 'API_IP_LIMIT' => '1200', 'AUTH_IP_LIMIT' => '60'];
$make = static function (array $overrides = []) use ($baseline): Config {
    $_ENV = array_replace($baseline, $overrides);
    return new Config(dirname(__DIR__));
};
$production = ['APP_ENV' => 'production', 'FRONTEND_URL' => 'https://exam.example.test',
    'CORS_ORIGINS' => 'https://exam.example.test', 'MAIL_TRANSPORT' => 'smtp', 'SMTP_HOST' => 'smtp.example.test'];
$check($make($production)->queuedResetDelivery(), 'production automatically queues reset delivery');
foreach (
    [
    ['CORS_ORIGINS' => '*'], ['CORS_ORIGINS' => 'null'], ['CORS_ORIGINS' => 'https://site.test/path'],
    ['CORS_ORIGINS' => 'https://user:pass@site.test'], ['TRUSTED_PROXIES' => '0.0.0.0/0'],
    ['TRUSTED_PROXIES' => '::/0'], ['TRUSTED_PROXIES' => '10.0.0.1/33'],
    ['TRUSTED_PROXIES' => '0.0.0.0/00'],
    ['TRUSTED_PROXIES' => '10.0.0.1/24/2'], ['LOGIN_ACCOUNT_LIMIT' => '0'],
    ['JWT_ISSUER' => ''], ['JWT_SECRET' => str_repeat('a', 513)],
    ['STORAGE_PATH' => dirname(__DIR__) . '/public/uploads'],
    ['STORAGE_PATH' => '../public/uploads'],
    ] as $index => $override
) {
    try {
        $make($override);
        throw new RuntimeException('Invalid configuration unexpectedly accepted.');
    } catch (InvalidArgumentException) {
        $check(true, 'invalid security configuration rejected #' . ($index + 1));
    }
}
foreach (
    [['RESET_DELIVERY' => 'immediate'], ['JWT_SECRET' => str_repeat('a', 64)],
    ['CORS_ORIGINS' => 'http://site.test'], ['MAIL_TRANSPORT' => 'file']] as $index => $override
) {
    try {
        $make(array_replace($production, $override));
        throw new RuntimeException('Invalid production configuration unexpectedly accepted.');
    } catch (InvalidArgumentException) {
        $check(true, 'production-only security requirement enforced #' . ($index + 1));
    }
}
$check(Network::contains('192.0.2.129', '192.0.2.128/25'), 'IPv4 CIDR includes correct partial-byte prefix');
$check(!Network::contains('192.0.2.127', '192.0.2.128/25'), 'IPv4 CIDR excludes adjacent address');
$check(Network::contains('2001:db8::abcd', '2001:db8::/48'), 'IPv6 CIDR membership');
$check(!Network::contains('2001:db9::1', '2001:db8::/32'), 'IPv6 CIDR rejects a different network');
$check(!Network::contains('192.0.2.1', '::/0'), 'different IP families cannot match');
$check(
    Network::ip('2001:0db8:0000:0000:0000:0000:0000:0001') === '2001:db8::1',
    'IP normalization removes alternate bucket spellings'
);
$request = new Request($make());
$_SERVER['REMOTE_ADDR'] = '192.0.2.10';
$_SERVER['HTTP_X_FORWARDED_FOR'] = '198.51.100.7';
$_SERVER['HTTP_X_FORWARDED_PROTO'] = 'https';
unset($_SERVER['HTTPS']);
$check($request->ip() === '192.0.2.10' && !$request->secure(), 'untrusted forwarding headers cannot spoof IP or HTTPS');
$request = new Request($make(['TRUSTED_PROXIES' => '192.0.2.0/24,2001:db8::/48']));
$check(
    $request->ip() === '198.51.100.7' && $request->secure(),
    'explicitly trusted proxy supplies client IP and HTTPS'
);
$_SERVER['HTTP_X_FORWARDED_FOR'] = '203.0.113.200,198.51.100.7,192.0.2.11';
$check($request->ip() === '198.51.100.7', 'nearest untrusted hop wins over attacker-controlled prefix');
$_SERVER['HTTP_X_FORWARDED_FOR'] = '203.0.113.7,not-an-ip';
$check($request->ip() === '192.0.2.10', 'malformed forwarded chain falls back to socket peer');
$_SERVER['HTTP_X_FORWARDED_FOR'] = implode(',', array_fill(0, 17, '198.51.100.7'));
$check($request->ip() === '192.0.2.10', 'oversized proxy chain is ignored');
$_SERVER['HTTP_X_FORWARDED_PROTO'] = 'https,http';
$check(!$request->secure(), 'ambiguous forwarded protocol does not assert HTTPS');
$_SERVER['HTTPS'] = 'on';
$check($request->secure(), 'direct server TLS is recognized');
$config = $make();
$tokens = new TokenService($config);
$claims = $tokens->decode($tokens->issue(['id' => 1, 'role' => 'student', 'token_version' => 0])['access_token']);
foreach (
    [['ver' => '0'], ['ver' => 4294967296], ['role' => 'superadmin'], ['nbf' => $claims['iat'] - 1],
    ['iat' => 0, 'nbf' => 0], ['jti' => ''], ['sub' => '0']] as $index => $override
) {
    try {
        $tokens->decode(JWT::encode(array_replace($claims, $override), $config->string('JWT_SECRET'), 'HS256'));
        throw new RuntimeException('Invalid claims unexpectedly accepted.');
    } catch (ApiException $error) {
        $check($error->status === 401, 'strict signed token claim validation #' . ($index + 1));
    }
}
foreach ([str_repeat('x', 2049), 'eyJhbGciOiJub25lIn0.e30.'] as $index => $invalid) {
    try {
        $tokens->decode($invalid);
        throw new RuntimeException('Invalid token unexpectedly accepted.');
    } catch (ApiException $error) {
        $check($error->status === 401, 'unbounded/unsigned token rejected #' . ($index + 1));
    }
}
try {
    Validator::password(['password' => str_repeat('é', 6), 'password_confirmation' => str_repeat('é', 6)]);
    throw new RuntimeException('Character minimum bypassed using multibyte text.');
} catch (ApiException $error) {
    $check($error->status === 422, 'multibyte bytes cannot bypass the password character minimum');
}
$check(Validator::password(['password' => str_repeat('é', 12), 'password_confirmation' => str_repeat('é', 12)])
    === str_repeat('é', 12), 'valid Unicode passwords remain supported within bcrypt byte limit');
foreach (['=1+1', '+1', '-1', '@SUM(A1)', " \t=1", "\r@x"] as $value) {
    $check(ResultsExportService::csvCell($value) === "'" . $value, 'spreadsheet formula prefix is neutralized');
}
$check(ResultsExportService::csvCell('Commerce') === 'Commerce', 'ordinary CSV text is preserved');
$storage = dirname(__DIR__, 2) . '/.local/log-check-' . bin2hex(random_bytes(8));
$logConfig = $make(['STORAGE_PATH' => $storage]);
$directory = PrivateStorage::directory($logConfig, 'logs');
try {
    file_put_contents($directory . '/application.log', str_repeat('x', 5242880));
    $logger = new Logger($logConfig);
    $logger->security('security.test', 'focused-check', 403, '192.0.2.10');
    $check(
        is_file($directory . '/application.previous.log')
        && filesize($directory . '/application.previous.log') === 5242880,
        'log rotation preserves one previous size-bounded file'
    );
    $line = json_decode(trim(file_get_contents($directory . '/application.log')), true, 8, JSON_THROW_ON_ERROR);
    $check(
        $line['request_id'] === 'focused-check' && !str_contains(json_encode($line), '192.0.2.10'),
        'rotated log contains correlation data without raw client IP'
    );
    file_put_contents($directory . '/application.log', str_repeat('y', 5242880));
    $logger->error('test.failure', 'focused-check', RuntimeException::class);
    $check(
        file_get_contents($directory . '/application.previous.log', false, null, 0, 1) === 'y',
        'subsequent rotation replaces the old backup instead of accumulating logs'
    );
} finally {
    foreach (['application.log', 'application.previous.log', '.writer.lock'] as $name) {
        if (is_file($directory . '/' . $name)) {
            unlink($directory . '/' . $name);
        }
    }
    rmdir($directory);
    rmdir($storage);
}
fwrite(STDOUT, "{$count} focused security checks passed.\n");
