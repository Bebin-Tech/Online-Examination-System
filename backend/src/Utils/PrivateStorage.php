<?php

declare(strict_types=1);

namespace App\Utils;

use App\Config\Config;
use RuntimeException;

final class PrivateStorage
{
    public static function directory(Config $config, string $name): string
    {
        if (!in_array($name, ['logs', 'mail', 'mail-queue', 'pdf', 'pdf/cache', 'pdf/tmp'], true)) {
            throw new RuntimeException('Unsupported private storage directory.');
        }
        $path = $config->storageRoot() . '/' . $name;
        if (!is_dir($path) && !mkdir($path, 0700, true) && !is_dir($path)) {
            throw new RuntimeException('Cannot create private storage directory.');
        }
        if (is_link($path)) {
            throw new RuntimeException('Private storage must be a local directory, not a symbolic link.');
        }
        // Windows/OneDrive may report directories as non-writable despite allowing file creation.
        // Actual mkdir/write failures are checked at the operation instead of trusting is_writable().
        chmod($path, 0700);
        return $path;
    }
}
