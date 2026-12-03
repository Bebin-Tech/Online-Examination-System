<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$arguments = getopt('', ['backend:', 'web-root:', 'database']);
$backend = realpath($arguments['backend'] ?? dirname(__DIR__));
$checks = [];
$check = static function (string $name, bool $ok, string $message) use (&$checks): void {
    $checks[] = ['check' => $name, 'ok' => $ok, 'message' => $message];
};
$inside = static function (string $path, string $parent): bool {
    $path = strtolower(str_replace('\\', '/', rtrim($path, '/\\')));
    $parent = strtolower(str_replace('\\', '/', rtrim($parent, '/\\')));
    return $path === $parent || str_starts_with($path, $parent . '/');
};
$check(
    'php',
    PHP_VERSION_ID >= 80236 && PHP_VERSION_ID < 80300,
    'Requires patched PHP 8.2.36+ on the requested 8.2 line.'
);
$check(
    'php-support-window',
    gmdate('Y-m-d') <= '2026-12-31',
    'PHP 8.2 security support ends 2026-12-31; upgrade and retest before that date.'
);
foreach (['pdo_mysql', 'mbstring', 'openssl', 'dom', 'xml', 'xmlwriter'] as $extension) {
    $check('extension:' . $extension, extension_loaded($extension), 'Required PHP extension.');
}
try {
    if (!$backend || !is_file($backend . '/vendor/autoload.php')) {
        throw new RuntimeException('Install the locked production Composer dependencies first.');
    }
    require $backend . '/vendor/autoload.php';
    Dotenv\Dotenv::createImmutable($backend)->safeLoad();
    $config = new App\Config\Config($backend);
    $web = realpath($arguments['web-root'] ?? dirname($backend, 3) . '/public_html');
    $check(
        'web-root',
        $web !== false && is_file($web . '/index.html'),
        'Public root must contain the compiled React entry point.'
    );
    $check(
        'private-source',
        $web !== false && !$inside($backend, $web),
        'Backend source must be outside the actual public root.'
    );
    $check('production-mode', $config->isProduction(), 'APP_ENV must be production.');
    $check('private-env', is_file($backend . '/.env'), 'Configure the private target .env; none is shipped.');
    $check(
        'database-credentials',
        $config->string('DB_PASSWORD') !== '' && $config->string('DB_USERNAME') !== 'root',
        'Use a dedicated application database user with a nonempty secret.'
    );
    $url = $config->string('FRONTEND_URL');
    $host = strtolower((string) parse_url($url, PHP_URL_HOST));
    $reserved = in_array($host, ['localhost', 'example.org', 'example.com', 'example.net'], true)
        || str_ends_with($host, '.test') || str_ends_with($host, '.example.org');
    $check(
        'origin',
        !$reserved && str_starts_with($url, 'https://'),
        'Use the real canonical HTTPS origin, not a sample/test domain.'
    );
    $check(
        'cors',
        in_array(rtrim($url, '/'), $config->origins(), true),
        'CORS must include the exact canonical HTTPS origin.'
    );
    $check(
        'api-path',
        $config->string('API_BASE_PATH', '/api/v1') === '/api/v1',
        'The deployment bridge uses /api/v1.'
    );
    $check(
        'mail',
        in_array($config->string('MAIL_TRANSPORT'), ['smtp', 'resend', 'manual'], true),
        'Configure verified operator recovery or network mail; test the selected recovery flow.'
    );
    $storage = $config->storageRoot();
    $resolvedStorage = realpath($storage);
    $check(
        'private-storage',
        $web !== false && $resolvedStorage !== false && !$inside($resolvedStorage, $web),
        'Resolve storage outside the real public root before starting PHP.'
    );
    $check(
        'writable-storage',
        is_dir($storage) && is_writable($storage),
        'Storage must be writable by the actual PHP/worker user.'
    );
    $installed = json_decode(
        (string) file_get_contents($backend . '/vendor/composer/installed.json'),
        true,
        512,
        JSON_THROW_ON_ERROR
    );
    $names = array_column($installed['packages'] ?? $installed, 'name');
    $check(
        'production-vendor',
        !in_array('phpunit/phpunit', $names, true) && !in_array('squizlabs/php_codesniffer', $names, true),
        'Install with --no-dev; test runners must not be deployed.'
    );
    $manifestPath = dirname($backend, 3) . '/release-manifest.json';
    $manifest = is_file($manifestPath)
        ? json_decode((string) file_get_contents($manifestPath), true, 512, JSON_THROW_ON_ERROR)
        : [];
    $check(
        'release-gate',
        ($manifest['deployable'] ?? false) === true,
        'Candidate or unaudited releases must not be published.'
    );
    if (array_key_exists('database', $arguments)) {
        $pdo = (new App\Config\Database($config))->pdo();
        $version = (string) $pdo->query('SELECT VERSION()')->fetchColumn();
        $check(
            'mysql',
            str_starts_with($version, '8.') && !str_contains($version, 'MariaDB'),
            'Requires MySQL 8; do not assume MariaDB equivalence.'
        );
        $tables = $pdo->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
        $required = ['users', 'exams', 'questions', 'options', 'attempts', 'attempt_answers', 'audit_logs',
            'password_reset_tokens', 'auth_rate_limits', 'attempt_events'];
        $check(
            'schema',
            array_diff($required, $tables) === [],
            'Import the initial schema once into an empty database.'
        );
        $admin = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role='admin' AND is_active=1")->fetchColumn();
        $check(
            'admin',
            $admin > 0,
            'Provision an Administrator through the private CLI; no default credentials exist.'
        );
    }
} catch (Throwable $error) {
    $check(
        'configuration',
        false,
        'Configuration/dependency/database verification failed (' . $error::class . '). Inspect private settings.'
    );
}
$success = !in_array(false, array_column($checks, 'ok'), true);
fwrite(
    STDOUT,
    json_encode(['success' => $success, 'checks' => $checks], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n"
);
exit($success ? 0 : 1);
