<?php

declare(strict_types=1);

namespace App\Utils;

final class Network
{
    public static function ip(string $value): ?string
    {
        return filter_var($value, FILTER_VALIDATE_IP) === false ? null : inet_ntop(inet_pton($value));
    }

    public static function validRange(string $range): bool
    {
        $parts = explode('/', $range);
        $address = self::ip($parts[0]);
        return count($parts) <= 2 && $address !== null
            && (!isset($parts[1]) || (preg_match('/^(?:0|[1-9][0-9]{0,2})$/D', $parts[1])
                && (int) $parts[1] <= strlen(inet_pton($address)) * 8));
    }

    public static function contains(string $ip, string $range): bool
    {
        if (!self::validRange($range) || self::ip($ip) === null) {
            return false;
        }
        $parts = explode('/', $range);
        $address = inet_pton($parts[0]);
        $candidate = inet_pton($ip);
        if (strlen($address) !== strlen($candidate)) {
            return false;
        }
        $bits = isset($parts[1]) ? (int) $parts[1] : strlen($address) * 8;
        $whole = intdiv($bits, 8);
        if (substr($address, 0, $whole) !== substr($candidate, 0, $whole)) {
            return false;
        }
        $remaining = $bits % 8;
        return $remaining === 0
            || (ord($address[$whole]) & (255 << (8 - $remaining)))
                === (ord($candidate[$whole]) & (255 << (8 - $remaining)));
    }
}
