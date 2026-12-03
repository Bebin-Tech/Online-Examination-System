<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use Closure;
use RuntimeException;

final class ResendMailer
{
    public function __construct(private readonly Config $config, private readonly ?Closure $request = null)
    {
    }

    public function send(string $email, string $subject, string $text, string $resetToken): void
    {
        $payload = [
            'from' => $this->config->string('MAIL_FROM_NAME', 'Commerce Examinations')
                . ' <' . $this->config->string('MAIL_FROM_ADDRESS') . '>',
            'to' => [$email],
            'subject' => $subject,
            'text' => $text,
        ];
        $headers = [
            'Authorization: Bearer ' . $this->config->string('RESEND_API_KEY'),
            'Content-Type: application/json',
            // Stable across retries, without exposing the reset token as a provider key.
            'Idempotency-Key: reset-' . hash('sha256', $email . ':' . $resetToken),
        ];
        try {
            $response = $this->request !== null
                ? ($this->request)($payload, $headers)
                : $this->request($payload, $headers);
            $status = $response['status'] ?? 0;
            $body = json_decode($response['body'] ?? '', true, 16, JSON_THROW_ON_ERROR);
            if ($status < 200 || $status >= 300 || !is_string($body['id'] ?? null) || $body['id'] === '') {
                throw new RuntimeException();
            }
        } catch (\Throwable) {
            // Provider error bodies can contain addresses or secrets. The queue logs only the class.
            throw new RuntimeException('HTTPS reset-mail delivery failed; the queued job will retry.');
        }
    }

    private function request(array $payload, array $headers): array
    {
        $context = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => implode("\r\n", $headers),
                'content' => json_encode($payload, JSON_THROW_ON_ERROR),
                'timeout' => 10,
                'ignore_errors' => true,
                'follow_location' => 0,
                'max_redirects' => 0,
            ],
            'ssl' => ['verify_peer' => true, 'verify_peer_name' => true],
        ]);
        // Fixed HTTPS endpoint: credentials cannot be redirected to a configurable URL.
        $body = @file_get_contents('https://api.resend.com/emails', false, $context, 0, 65537);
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
