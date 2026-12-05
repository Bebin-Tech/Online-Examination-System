<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use Closure;
use RuntimeException;

final class BrevoMailer
{
    public function __construct(private readonly Config $config, private readonly ?Closure $request = null)
    {
    }

    public function send(string $email, string $subject, string $text, string $resetToken): void
    {
        // Stable across queue retries. Brevo's deduplication window is 15 minutes, not indefinite.
        $hash = hash('sha256', $email . ':' . $resetToken);
        $key = substr($hash, 0, 8) . '-' . substr($hash, 8, 4) . '-4' . substr($hash, 13, 3)
            . '-8' . substr($hash, 17, 3) . '-' . substr($hash, 20, 12);
        $payload = [
            'sender' => ['name' => $this->config->string('MAIL_FROM_NAME', 'Commerce Exam Portal'),
                'email' => $this->config->string('MAIL_FROM_ADDRESS')],
            'to' => [['email' => $email]],
            'subject' => $subject,
            'textContent' => $text,
            'headers' => ['idempotencyKey' => $key],
        ];
        $headers = ['api-key: ' . $this->config->string('BREVO_API_KEY'),
            'Accept: application/json', 'Content-Type: application/json'];
        try {
            $response = $this->request !== null
                ? ($this->request)($payload, $headers)
                : $this->request($payload, $headers);
            $status = $response['status'] ?? 0;
            $body = json_decode($response['body'] ?? '', true, 16, JSON_THROW_ON_ERROR);
            // An acknowledged replay means the original request was accepted; consume its queue job.
            // Match the specific idempotency error, never a general duplicate/validation failure.
            if (
                $status === 400 && ($body['code'] ?? null) === 'duplicate_parameter'
                && ($body['message'] ?? null) === 'Email for the idempotency key has already been processed'
            ) {
                return;
            }
            if (
                $status < 200 || $status >= 300 || !is_string($body['messageId'] ?? null)
                || $body['messageId'] === ''
            ) {
                throw new RuntimeException();
            }
        } catch (\Throwable) {
            // Never include provider responses, sender addresses, reset links or keys in diagnostics.
            throw new RuntimeException('HTTPS reset-mail delivery failed; the queued job will retry.');
        }
    }

    private function request(array $payload, array $headers): array
    {
        $context = stream_context_create([
            'http' => [
                'method' => 'POST', 'header' => implode("\r\n", $headers),
                'content' => json_encode($payload, JSON_THROW_ON_ERROR),
                'timeout' => 10, 'ignore_errors' => true, 'follow_location' => 0, 'max_redirects' => 0,
            ],
            'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
        ]);
        // Fixed TLS endpoint prevents a configured host or redirect from receiving the private key.
        $body = @file_get_contents('https://api.brevo.com/v3/smtp/email', false, $context, 0, 65537);
        $status = 0;
        foreach ($http_response_header ?? [] as $line) {
            if (preg_match('~^HTTP/\S+ (\d{3})(?: |$)~', $line, $match)) {
                $status = (int) $match[1];
            }
        }
        if ($body === false || strlen($body) > 65536) {
            throw new RuntimeException('HTTPS mail response unavailable.');
        }
        return ['status' => $status, 'body' => $body];
    }
}
