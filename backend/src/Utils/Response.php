<?php

declare(strict_types=1);

namespace App\Utils;

class Response
{
    public function __construct(
        public readonly mixed $data = null,
        public readonly string $message = 'Request completed.',
        public readonly int $status = 200,
        public readonly ?array $errors = null,
        public readonly array $headers = []
    ) {
    }

    public function send(): void
    {
        http_response_code($this->status);
        header('Content-Type: application/json; charset=utf-8');
        foreach ($this->headers as $key => $value) {
            header($key . ': ' . $value);
        }
        echo json_encode([
            'success' => $this->status < 400,
            'data' => $this->data,
            'message' => $this->message,
            'errors' => $this->errors,
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
            | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT);
    }
}
