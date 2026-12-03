<?php

declare(strict_types=1);

use App\Config\Config;
use App\Services\PasswordService;
use App\Services\TokenService;
use App\Utils\ApiException;
use App\Utils\Request;
use App\Utils\Response;
use App\Utils\Router;
use App\Utils\Validator;
use Firebase\JWT\JWT;

require dirname(__DIR__) . '/vendor/autoload.php';

$_ENV['APP_ENV'] = 'testing';
$_ENV['JWT_SECRET'] = bin2hex(random_bytes(32));
$_ENV['MAIL_TRANSPORT'] = 'file';
$config = new Config(dirname(__DIR__));
$tokens = new TokenService($config);
$count = 0;
$check = static function (bool $condition, string $message) use (&$count): void {
    if (!$condition) {
        throw new RuntimeException($message);
    }
    $count++;
    fwrite(STDOUT, "PASS: {$message}\n");
};
$reject = static function (callable $operation, int $status, string $message) use ($check): void {
    try {
        $operation();
    } catch (ApiException $error) {
        $check($error->status === $status, $message);
        return;
    }
    throw new RuntimeException($message);
};
$user = ['id' => 42, 'role' => 'student', 'token_version' => 3];
$issued = $tokens->issue($user);
$claims = $tokens->decode($issued['access_token']);
$check(
    $claims['sub'] === '42' && $claims['role'] === 'student' && $claims['ver'] === 3,
    'JWT preserves identity/role/version'
);
$check($claims['exp'] - $claims['iat'] === 7200, 'JWT expiry is bounded');
$parts = explode('.', $issued['access_token']);
$parts[1] = JWT::urlsafeB64Encode('{"sub":"1","role":"admin"}');
$reject(fn () => $tokens->decode(implode('.', $parts)), 401, 'tampered payload rejected');
$expired = $claims;
$expired['iat'] = time() - 100;
$expired['nbf'] = time() - 100;
$expired['exp'] = time() - 1;
$reject(
    fn () => $tokens->decode(JWT::encode($expired, $config->string('JWT_SECRET'), 'HS256')),
    401,
    'expired signature-valid token rejected'
);
$wrongAudience = $claims;
$wrongAudience['aud'] = 'another-app';
$reject(
    fn () => $tokens->decode(JWT::encode($wrongAudience, $config->string('JWT_SECRET'), 'HS256')),
    401,
    'wrong audience rejected'
);
$wrongIssuer = $claims;
$wrongIssuer['iss'] = 'another-issuer';
$reject(
    fn () => $tokens->decode(JWT::encode($wrongIssuer, $config->string('JWT_SECRET'), 'HS256')),
    401,
    'wrong issuer rejected'
);
$reject(
    fn () => $tokens->decode(JWT::encode($claims, $config->string('JWT_SECRET'), 'HS512')),
    401,
    'unapproved signing algorithm rejected'
);
$check(Validator::email('  Student@Example.test  ') === 'student@example.test', 'email normalized');
$reject(fn () => Validator::only(['role' => 'admin'], ['name']), 422, 'role mass-assignment rejected');
$reject(
    fn () => Validator::password(['password' => 'short', 'password_confirmation' => 'short']),
    422,
    'short password rejected'
);
$reject(
    fn () => Validator::password(['password' => str_repeat('x', 73), 'password_confirmation' => str_repeat('x', 73)]),
    422,
    'bcrypt byte limit enforced'
);
$passwords = new PasswordService();
$password = bin2hex(random_bytes(16));
$hash = $passwords->hash($password);
$check(
    $passwords->verify($password, $hash) && !$passwords->verify('wrong-password', $hash),
    'password hash verification'
);
$check(!$passwords->verify('password', null), 'dummy hash cannot authenticate unknown account');

$_SERVER['REQUEST_METHOD'] = 'GET';
$_SERVER['REQUEST_URI'] = '/api/v1/items/123';
$router = new Router();
$router->add('GET', '/items/{id}', fn ($request, $params) => new Response(['id' => (int) $params['id']]));
$check($router->dispatch(new Request($config))->data['id'] === 123, 'router resolves bounded numeric IDs');
$_SERVER['REQUEST_METHOD'] = 'POST';
$reject(fn () => $router->dispatch(new Request($config)), 405, 'router rejects wrong method');
$_SERVER['REQUEST_URI'] = '/api/v1/items/0';
$reject(fn () => $router->dispatch(new Request($config)), 404, 'router rejects zero IDs');
fwrite(STDOUT, "{$count} auth/foundation checks passed.\n");
