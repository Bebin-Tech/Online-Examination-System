<?php

declare(strict_types=1);

namespace Tests\Unit;

use App\Config\Config;
use App\Services\ResendMailer;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use RuntimeException;

final class ResendMailerTest extends TestCase
{
    private array $saved;

    protected function setUp(): void
    {
        $this->saved = $_ENV;
        $_ENV = array_replace($_ENV, [
            'APP_ENV' => 'production', 'JWT_SECRET' => hash('sha256', 'fixture-only-never-a-deployment-secret'),
            'FRONTEND_URL' => 'https://exam.example.test', 'CORS_ORIGINS' => 'https://exam.example.test',
            'MAIL_TRANSPORT' => 'resend', 'RESEND_API_KEY' => 're_' . str_repeat('fixtureonly', 4),
            'MAIL_FROM_ADDRESS' => 'exams@example.test', 'MAIL_FROM_NAME' => 'Commerce Examinations',
            'RESET_DELIVERY' => 'queued', 'TRUSTED_PROXIES' => '', 'STORAGE_PATH' => '',
        ]);
    }

    protected function tearDown(): void
    {
        $_ENV = $this->saved;
    }

    public function testHttpsMailDoesNotRequireSmtpConfiguration(): void
    {
        $_ENV['SMTP_HOST'] = '';
        $config = new Config(dirname(__DIR__, 3));
        self::assertTrue($config->isProduction());
        self::assertTrue($config->queuedResetDelivery());
    }

    public function testPayloadAndRetryKeyRemainStableWithoutPuttingTokenInHeaders(): void
    {
        $calls = [];
        $client = static function (array $payload, array $headers) use (&$calls): array {
            $calls[] = [$payload, $headers];
            return ['status' => 200, 'body' => '{"id":"fixture-message"}'];
        };
        $sender = new ResendMailer(new Config(dirname(__DIR__, 3)), $client);
        $token = str_repeat('a', 64);
        $text = 'https://exam.example.test/reset-password#token=' . $token;
        $sender->send('student@example.test', 'Reset password', $text, $token);
        $sender->send('student@example.test', 'Reset password', $text, $token);
        self::assertSame($calls[0], $calls[1]);
        self::assertSame(['student@example.test'], $calls[0][0]['to']);
        self::assertSame($text, $calls[0][0]['text']);
        self::assertStringNotContainsString($token, implode('\n', $calls[0][1]));
        $sender->send('student@example.test', 'Reset password', $text, str_repeat('b', 64));
        self::assertNotSame($calls[0][1][2], $calls[2][1][2]);
    }

    public static function failures(): array
    {
        return [
            'unauthorized' => [401, '{"message":"private-provider-diagnostic"}'],
            'limited' => [429, '{"message":"private-provider-diagnostic"}'],
            'server' => [503, '{"message":"private-provider-diagnostic"}'],
            'redirect' => [302, '{}'],
            'missing-id' => [200, '{}'],
            'malformed' => [200, 'private-provider-diagnostic'],
        ];
    }

    #[DataProvider('failures')]
    public function testFailedDeliveryRemainsRetryableWithoutLeakingProviderBody(int $status, string $body): void
    {
        $client = static fn (): array => ['status' => $status, 'body' => $body];
        try {
            (new ResendMailer(new Config(dirname(__DIR__, 3)), $client))
                ->send('student@example.test', 'Reset', 'Private reset link', str_repeat('a', 64));
            self::fail('Expected the queue to retain the failed delivery.');
        } catch (RuntimeException $error) {
            self::assertStringNotContainsString('private-provider-diagnostic', $error->getMessage());
            self::assertStringNotContainsString($_ENV['RESEND_API_KEY'], $error->getMessage());
            self::assertNull($error->getPrevious());
        }
    }

    public function testMalformedApiKeyFailsConfigurationBeforeAnyNetworkRequest(): void
    {
        $_ENV['RESEND_API_KEY'] = "re_invalid\r\nInjected: value";
        $this->expectException(\InvalidArgumentException::class);
        new Config(dirname(__DIR__, 3));
    }
}
