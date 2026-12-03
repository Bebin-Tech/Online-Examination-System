<?php

declare(strict_types=1);

namespace App\Utils;

final class Router
{
    private array $routes = [];

    public function add(string $method, string $path, callable $handler, array $middleware = []): void
    {
        $this->routes[] = [$method, $path, $handler, $middleware];
    }

    public function dispatch(Request $request): Response
    {
        $allowed = [];
        $base = $request->config->string('API_BASE_PATH', '/api/v1');
        foreach ($this->routes as [$method, $path, $handler, $middleware]) {
            $pattern = preg_replace(
                '/\\\{([a-zA-Z][a-zA-Z0-9_]*)\\\}/',
                '(?P<$1>[1-9][0-9]{0,17})',
                preg_quote($base . $path, '~')
            );
            if (preg_match('~^' . $pattern . '$~D', $request->path(), $matches) !== 1) {
                continue;
            }
            $allowed[] = $method;
            if ($request->method() !== $method) {
                continue;
            }
            foreach ($middleware as $check) {
                $check($request);
            }
            $params = array_filter($matches, 'is_string', ARRAY_FILTER_USE_KEY);
            return $handler($request, $params);
        }
        if ($allowed !== []) {
            throw new ApiException(
                405,
                'Method not allowed.',
                null,
                ['Allow' => implode(', ', array_unique($allowed))]
            );
        }
        throw new ApiException(404, 'Resource not found.');
    }
}
