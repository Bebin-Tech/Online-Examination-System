<?php

declare(strict_types=1);

namespace App\Utils;

use InvalidArgumentException;

final class Decimal
{
    public static function units(string $value): int
    {
        if (!preg_match('/^([0-9]{1,8})(?:\.([0-9]{1,2}))?$/D', $value, $parts)) {
            throw new InvalidArgumentException('Invalid nonnegative two-place decimal.');
        }
        return (int) $parts[1] * 100 + (int) str_pad($parts[2] ?? '', 2, '0');
    }

    public static function format(int $units): string
    {
        $sign = $units < 0 ? '-' : '';
        $units = abs($units);
        return $sign . intdiv($units, 100) . '.' . str_pad((string) ($units % 100), 2, '0', STR_PAD_LEFT);
    }

    public static function percentage(int $score, int $maximum): string
    {
        if ($maximum <= 0) {
            throw new InvalidArgumentException('Maximum score must be positive.');
        }
        // Integer half-up rounding; pass/fail uses the unrounded ratio independently.
        $scaled = max(0, $score) * 10000;
        $rounded = intdiv($scaled, $maximum) + (int) (($scaled % $maximum) * 2 >= $maximum);
        return self::format($rounded);
    }
}
