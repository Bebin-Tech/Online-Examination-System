<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Config\Config;
use App\Services\PasswordService;
use App\Services\TokenService;
use App\Utils\ApiException;
use App\Utils\Validator;
use Firebase\JWT\JWT;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class AuthTest extends TestCase
{
    private array $environment;
    private Config $config;
    private TokenService $tokens;

    protected function setUp(): void
    {
        $this->environment = $_ENV;
        $_ENV = array_replace($_ENV, ['APP_ENV' => 'testing', 'JWT_SECRET' => bin2hex(random_bytes(32)),
            'JWT_ISSUER' => 'commerce-unit', 'JWT_AUDIENCE' => 'commerce-unit-web', 'JWT_TTL_SECONDS' => '7200',
            'FRONTEND_URL' => 'http://localhost:5173', 'CORS_ORIGINS' => 'http://localhost:5173',
            'TRUSTED_PROXIES' => '', 'MAIL_TRANSPORT' => 'file', 'RESET_DELIVERY' => 'auto',
            'STORAGE_PATH' => dirname(__DIR__, 3) . '/storage']);
        JWT::$timestamp = null;
        JWT::$leeway = 0;
        $this->config = new Config(dirname(__DIR__, 3));
        $this->tokens = new TokenService($this->config);
    }

    protected function tearDown(): void
    {
        $_ENV = $this->environment;
        JWT::$timestamp = null;
        JWT::$leeway = 0;
    }

    public static function roles(): array
    {
        return [['student'], ['admin']];
    }

    #[DataProvider('roles')]
    public function testIssuedSessionHasBoundedIdentityAndRole(string $role): void
    {
        $session = $this->tokens->issue(['id' => 42, 'role' => $role, 'token_version' => 7]);
        $claims = $this->tokens->decode($session['access_token']);
        self::assertSame('42', $claims['sub']);
        self::assertSame($role, $claims['role']);
        self::assertSame(7, $claims['ver']);
        self::assertSame(7200, $claims['exp'] - $claims['iat']);
        self::assertSame('Bearer', $session['token_type']);
        self::assertSame(gmdate('Y-m-d\TH:i:s\Z', $claims['exp']), $session['expires_at']);
    }

    public function testTamperingCannotPromoteStudentToAdmin(): void
    {
        $parts = explode('.', $this->session()['access_token']);
        $parts[1] = JWT::urlsafeB64Encode('{"sub":"1","role":"admin"}');
        $this->expectUnauthorized(implode('.', $parts));
    }

    public static function invalidClaims(): array
    {
        return [
            'wrong issuer' => [['iss' => 'another-issuer']],
            'wrong audience' => [['aud' => 'another-audience']],
            'numeric identity' => [['sub' => 42]],
            'zero identity' => [['sub' => '0']],
            'invented role' => [['role' => 'superuser']],
            'string version' => [['ver' => '7']],
            'negative version' => [['ver' => -1]],
            'unbounded version' => [['ver' => 4294967296]],
            'invalid token ID' => [['jti' => 'not-a-token-id']],
        ];
    }

    #[DataProvider('invalidClaims')]
    public function testSignedButInvalidClaimsAreRejected(array $changes): void
    {
        $claims = array_replace($this->claims(), $changes);
        $this->expectUnauthorized(JWT::encode($claims, $this->config->string('JWT_SECRET'), 'HS256'));
    }

    public function testExpiredSignedTokenIsRejected(): void
    {
        $claims = array_replace($this->claims(), ['iat' => time() - 100, 'nbf' => time() - 100, 'exp' => time() - 1]);
        $this->expectUnauthorized(JWT::encode($claims, $this->config->string('JWT_SECRET'), 'HS256'));
    }

    public function testFutureTokenIsRejected(): void
    {
        $future = time() + 100;
        $claims = array_replace($this->claims(), ['iat' => $future, 'nbf' => $future, 'exp' => $future + 100]);
        $this->expectUnauthorized(JWT::encode($claims, $this->config->string('JWT_SECRET'), 'HS256'));
    }

    public function testAlgorithmConfusionIsRejected(): void
    {
        $this->expectUnauthorized(JWT::encode($this->claims(), $this->config->string('JWT_SECRET'), 'HS512'));
    }

    public function testExcessiveSignedLifetimeIsRejected(): void
    {
        $claims = $this->claims();
        $claims['exp'] = $claims['iat'] + 43201;
        $this->expectUnauthorized(JWT::encode($claims, $this->config->string('JWT_SECRET'), 'HS256'));
    }

    public function testRequestedLifetimeIsBounded(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->tokens->issue(['id' => 42, 'role' => 'student', 'token_version' => 0], 43201);
    }

    public function testPasswordHashesVerifyAndSignalUpgrade(): void
    {
        $passwords = new PasswordService();
        $password = bin2hex(random_bytes(16));
        $hash = $passwords->hash($password);
        self::assertTrue($passwords->verify($password, $hash));
        self::assertFalse($passwords->verify('wrong-password', $hash));
        self::assertFalse($passwords->verify($password, null));
        self::assertFalse($passwords->needsRehash($hash));
        self::assertTrue($passwords->needsRehash(password_hash($password, PASSWORD_BCRYPT, ['cost' => 4])));
        self::assertSame(12, password_get_info($hash)['options']['cost']);
    }

    public static function rejectedPasswords(): array
    {
        return [['too-short'], [str_repeat('x', 73)], [str_repeat('🙂', 19)], ['long-password' . "\0"]];
    }

    #[DataProvider('rejectedPasswords')]
    public function testPasswordLimitsRejectInvalidInput(string $password): void
    {
        $this->expectException(ApiException::class);
        Validator::password(['password' => $password, 'password_confirmation' => $password]);
    }

    public function testUnicodeAndExactConfirmationAreSupported(): void
    {
        $password = str_repeat('🙂', 12);
        self::assertSame($password, Validator::password([
            'password' => $password, 'password_confirmation' => $password,
        ]));
        $this->expectException(ApiException::class);
        Validator::password(['password' => $password, 'password_confirmation' => $password . 'x']);
    }

    public function testRegistrationCannotAssignPrivilegedFields(): void
    {
        self::assertSame('student@example.test', Validator::email(' Student@Example.test '));
        $this->expectException(ApiException::class);
        Validator::only(['role' => 'admin'], ['name', 'email', 'password', 'password_confirmation']);
    }

    private function session(): array
    {
        return $this->tokens->issue(['id' => 42, 'role' => 'student', 'token_version' => 7]);
    }

    private function claims(): array
    {
        return $this->tokens->decode($this->session()['access_token']);
    }

    private function expectUnauthorized(string $token): void
    {
        try {
            $this->tokens->decode($token);
            self::fail('Invalid token was accepted.');
        } catch (ApiException $error) {
            self::assertSame(401, $error->status);
            self::assertSame('Invalid or expired access token.', $error->getMessage());
        }
    }
}
