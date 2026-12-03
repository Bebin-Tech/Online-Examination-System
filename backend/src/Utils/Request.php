<?php

declare(strict_types=1);

namespace App\Utils;

use App\Config\Config;
use JsonException;

final class Request
{
    private ?array $body = null;
    public ?array $user = null;

    public function __construct(public readonly Config $config)
    {
    }

    public function method(): string
    {
        return strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    }

    public function path(): string
    {
        $path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
        return is_string($path) ? $path : '/';
    }

    public function header(string $name): string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        return (string) ($_SERVER[$key] ?? '');
    }

    public function ip(): string
    {
        $peer = Network::ip((string) ($_SERVER['REMOTE_ADDR'] ?? '')) ?? '0.0.0.0';
        if (!$this->trusted($peer)) {
            return $peer;
        }
        $forwarded = $this->header('X-Forwarded-For');
        if ($forwarded === '' || strlen($forwarded) > 1024) {
            return $peer;
        }
        $chain = array_map('trim', explode(',', $forwarded));
        if (count($chain) > 16) {
            return $peer;
        }
        foreach ($chain as &$address) {
            $address = Network::ip($address);
            if ($address === null) {
                return $peer;
            }
        }
        unset($address);
        // Walk right-to-left. Untrusted prefixes cannot override the nearest untrusted hop.
        $candidate = $peer;
        foreach (array_reverse($chain) as $address) {
            if (!$this->trusted($candidate)) {
                break;
            }
            $candidate = $address;
        }
        return $candidate;
    }

    public function secure(): bool
    {
        $https = strtolower((string) ($_SERVER['HTTPS'] ?? ''));
        if ($https === 'on' || $https === '1') {
            return true;
        }
        $peer = Network::ip((string) ($_SERVER['REMOTE_ADDR'] ?? ''));
        return $peer !== null && $this->trusted($peer)
            && strtolower(trim($this->header('X-Forwarded-Proto'))) === 'https';
    }

    private function trusted(string $address): bool
    {
        foreach ($this->config->trustedProxies() as $range) {
            if (Network::contains($address, $range)) {
                return true;
            }
        }
        return false;
    }

    public function json(): array
    {
        if ($this->body !== null) {
            return $this->body;
        }
        $type = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
        if ($type !== 'application/json') {
            throw new ApiException(415, 'Content-Type must be application/json.');
        }
        $max = $this->config->integer('JSON_MAX_BYTES', 65536, 1024, 1048576);
        if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > $max) {
            throw new ApiException(413, 'Request body is too large.');
        }
        $raw = file_get_contents('php://input', false, null, 0, $max + 1);
        if ($raw === false || strlen($raw) > $max) {
            throw new ApiException(413, 'Request body is too large.');
        }
        try {
            $object = json_decode($raw, false, 32, JSON_THROW_ON_ERROR | JSON_BIGINT_AS_STRING);
        } catch (JsonException) {
            throw new ApiException(400, 'Malformed JSON body.');
        }
        if (!$object instanceof \stdClass) {
            throw new ApiException(400, 'Request body must be a JSON object.');
        }
        $this->body = (array) $object;
        return $this->body;
    }
}
