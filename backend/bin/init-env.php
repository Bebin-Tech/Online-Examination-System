<?php

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}

$root = dirname(__DIR__);
$target = $root . '/.env';
if (file_exists($target)) {
    fwrite(STDERR, ".env already exists; refusing to overwrite secrets.\n");
    exit(1);
}
$template = file_get_contents($root . '/.env.example');
if ($template === false) {
    fwrite(STDERR, "Cannot read .env.example.\n");
    exit(1);
}
$content = str_replace(
    "JWT_SECRET=\n",
    'JWT_SECRET=' . bin2hex(random_bytes(32)) . "\n",
    str_replace("\r\n", "\n", $template)
);
$handle = fopen($target, 'x');
if ($handle === false) {
    fwrite(STDERR, "Cannot create .env.\n");
    exit(1);
}
if (fwrite($handle, $content) !== strlen($content)) {
    fclose($handle);
    fwrite(STDERR, "Could not write complete .env; inspect the file before proceeding.\n");
    exit(1);
}
fclose($handle);
chmod($target, 0600);
fwrite(STDOUT, "Created backend/.env with a random signing key. Configure database and mail values before serving.\n");
