<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Config\Config;
use App\Services\BrevoMailer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

final class BrevoMailerTest extends TestCase
{
    private array $saved;

    protected function setUp(): void
    {
        $this->saved = $_ENV;
        $_ENV = array_replace($_ENV, [
            'APP_ENV' => 'production', 'JWT_SECRET' => hash('sha256', 'fixture-only-never-a-deployment-secret'),
            'FRONTEND_URL' => 'https://exam.example.test', 'CORS_ORIGINS' => 'https://exam.example.test',
            'MAIL_TRANSPORT' => 'brevo', 'BREVO_API_KEY' => 'xkeysib-' . str_repeat('fixtureonly', 5),
            'MAIL_FROM_ADDRESS' => 'owner@gmail.com', 'MAIL_FROM_NAME' => 'Commerce Exam Portal',
            'RESET_DELIVERY' => 'queued', 'TRUSTED_PROXIES' => '', 'STORAGE_PATH' => '', 'SMTP_HOST' => '',
        ]);
    }

    protected function tearDown(): void
    {
        $_ENV = $this->saved;
    }

    public function testVerifiedFreeAddressUsesHttpsWithoutSmtpAndRetriesHaveStableKeys(): void
    {
        $config = new Config(dirname(__DIR__, 3));
        self::assertTrue($config->queuedResetDelivery());
        $calls = [];
        $client = static function (array $payload, array $headers) use (&$calls): array {
            $calls[] = [$payload, $headers];
            return ['status' => 201, 'body' => '{"messageId":"<fixture-message>"}'];
        };
        $sender = new BrevoMailer($config, $client);
        $token = str_repeat('a', 64);
        $text = 'https://exam.example.test/reset-password#token=' . $token;
        $sender->send('student@example.test', 'Reset password', $text, $token);
        $sender->send('student@example.test', 'Reset password', $text, $token);
        self::assertSame($calls[0], $calls[1]);
        self::assertSame(['email' => 'student@example.test'], $calls[0][0]['to'][0]);
        self::assertSame('owner@gmail.com', $calls[0][0]['sender']['email']);
        self::assertSame($text, $calls[0][0]['textContent']);
        self::assertStringNotContainsString($token, json_encode($calls[0][0]['headers']));
        $sender->send('student@example.test', 'Reset password', $text, str_repeat('b', 64));
        self::assertNotSame($calls[0][0]['headers'], $calls[2][0]['headers']);
    }

    public static function failures(): array
    {
        return [
            'unauthorized' => [401, '{"message":"private-diagnostic"}'],
            'unverified' => [400, '{"code":"invalid_parameter","message":"private-diagnostic"}'],
            'unrelated-duplicate' => [400, '{"code":"duplicate_parameter","message":"private-diagnostic"}'],
            'limited' => [429, '{"message":"private-diagnostic"}'],
            'server' => [503, '{"message":"private-diagnostic"}'],
            'redirect' => [302, '{}'], 'missing-id' => [201, '{}'], 'empty-id' => [201, '{"messageId":""}'],
            'malformed' => [201, 'private-diagnostic'],
        ];
    }

    #[DataProvider('failures')]
    public function testFailuresRetainJobWithoutLeakingDiagnostics(int $status, string $body): void
    {
        $client = static fn (): array => ['status' => $status, 'body' => $body];
        try {
            (new BrevoMailer(new Config(dirname(__DIR__, 3)), $client))
                ->send('student@example.test', 'Reset', 'Private reset link', str_repeat('a', 64));
            self::fail('Expected retryable delivery failure.');
        } catch (RuntimeException $error) {
            self::assertStringNotContainsString('private-diagnostic', $error->getMessage());
            self::assertStringNotContainsString($_ENV['BREVO_API_KEY'], $error->getMessage());
            self::assertNull($error->getPrevious());
        }
    }

    public function testHeaderInjectionFailsBeforeNetworkAccess(): void
    {
        $_ENV['BREVO_API_KEY'] = "xkeysib-fixture\r\nInjected: value";
        $this->expectException(\InvalidArgumentException::class);
        new Config(dirname(__DIR__, 3));
    }

    public function testAcknowledgedIdempotencyReplayIsConsumed(): void
    {
        $calls = 0;
        $client = static function () use (&$calls): array {
            $calls++;
            return ['status' => 400, 'body' => json_encode([
                'code' => 'duplicate_parameter',
                'message' => 'Email for the idempotency key has already been processed',
            ])];
        };
        (new BrevoMailer(new Config(dirname(__DIR__, 3)), $client))
            ->send('student@example.test', 'Reset', 'Private reset link', str_repeat('a', 64));
        self::assertSame(1, $calls, 'Acknowledged retries complete without a delivery exception.');
    }
}
