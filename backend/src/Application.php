<?php

declare(strict_types=1);

namespace App;

use App\Config\Config;
use App\Config\Database;
use App\Controllers\AuthController;
use App\Controllers\HealthController;
use App\Controllers\StudentController;
use App\Controllers\AdminController;
use App\Middleware\AuthMiddleware;
use App\Middleware\SecurityMiddleware;
use App\Models\User;
use App\Models\Exam;
use App\Models\Attempt;
use App\Services\AuditService;
use App\Services\AuthService;
use App\Services\MailService;
use App\Services\PasswordService;
use App\Services\RateLimiter;
use App\Services\TokenService;
use App\Services\AttemptService;
use App\Services\AttemptPresenter;
use App\Services\GradingService;
use App\Services\SnapshotService;
use App\Services\StudentCatalogService;
use App\Services\AdminGuard;
use App\Services\AdminAuthoringService;
use App\Services\AdminDirectoryService;
use App\Services\AdminReportService;
use App\Services\CsvQuestionService;
use App\Services\ResultFilters;
use App\Services\ResultsExportService;
use App\Services\ResetMailQueue;
use App\Utils\ApiException;
use App\Utils\Logger;
use App\Utils\Request;
use App\Utils\Response;
use App\Utils\Router;
use Throwable;

final class Application
{
    public readonly Database $database;
    public readonly User $users;
    public readonly PasswordService $passwords;
    public readonly TokenService $tokens;
    public readonly AuditService $audit;
    public readonly AttemptService $attempts;
    public readonly AdminAuthoringService $authoring;
    public readonly ResetMailQueue $resetMail;
    private readonly RateLimiter $limiter;
    private readonly Router $router;
    private readonly Logger $logger;

    public function __construct(public readonly Config $config, public readonly string $requestId)
    {
        $this->database = new Database($config);
        $this->users = new User($this->database);
        $this->passwords = new PasswordService();
        $this->tokens = new TokenService($config);
        $this->audit = new AuditService($this->database, $requestId);
        $this->logger = new Logger($config);
        $limiter = new RateLimiter($this->database, $config);
        $this->limiter = $limiter;
        $mail = new MailService($config);
        $this->resetMail = new ResetMailQueue($config, $this->database, $mail, $this->logger, $requestId);
        $auth = new AuthService(
            $this->database,
            $config,
            $this->users,
            $this->passwords,
            $this->tokens,
            $limiter,
            $this->audit,
            $mail,
            $this->resetMail,
            $this->logger,
            $requestId
        );
        $controller = new AuthController($auth, $limiter);
        $health = new HealthController($this->database);
        $middleware = new AuthMiddleware($this->users, $this->tokens);
        $exams = new Exam($this->database);
        $this->attempts = new AttemptService(
            $this->database,
            $config,
            $this->users,
            $exams,
            new Attempt($this->database),
            new SnapshotService($exams),
            new GradingService(),
            new AttemptPresenter(),
            $this->tokens,
            $this->audit
        );
        $student = new StudentController(
            new StudentCatalogService($this->database, $exams, $this->attempts),
            $this->attempts,
            $limiter
        );
        $guard = new AdminGuard($this->database, $this->users);
        $this->authoring = new AdminAuthoringService(
            $this->database,
            $guard,
            $exams,
            new SnapshotService($exams),
            $this->audit
        );
        $admin = new AdminController(
            $this->authoring,
            new AdminDirectoryService($this->database, $guard, $this->authoring, $this->users, $this->audit),
            new CsvQuestionService($this->authoring),
            new AdminReportService(
                $this->database,
                $guard,
                $this->attempts,
                new AttemptPresenter(),
                new GradingService(),
                new ResultFilters(),
                new ResultsExportService($config),
                $this->audit
            ),
            $limiter
        );
        $this->router = new Router();
        $routes = require $config->root . '/routes/api.php';
        $routes($this->router, $controller, $health, $middleware, $student, $admin);
    }

    public function handle(): void
    {
        header('X-Request-ID: ' . $this->requestId);
        $request = new Request($this->config);
        try {
            (new SecurityMiddleware())->apply($request);
            if ($request->method() === 'OPTIONS' && $request->header('Origin') !== '') {
                http_response_code(204);
                return;
            }
            if (
                !($request->method() === 'GET'
                && $request->path() === $this->config->string('API_BASE_PATH', '/api/v1') . '/health')
            ) {
                $this->limiter->consume(
                    'api-request:ip:' . $request->ip(),
                    $this->config->integer('API_IP_LIMIT', 1200, 10, 100000),
                    60,
                    60
                );
                if (str_starts_with($request->path(), $this->config->string('API_BASE_PATH', '/api/v1') . '/auth/')) {
                    $this->limiter->consume(
                        'auth-request:ip:' . $request->ip(),
                        $this->config->integer('AUTH_IP_LIMIT', 60, 5, 10000),
                        60,
                        60
                    );
                }
            }
            $this->router->dispatch($request)->send();
        } catch (ApiException $error) {
            if (in_array($error->status, [401, 403, 413, 429], true)) {
                $this->logger->security('security.request_rejected', $this->requestId, $error->status, $request->ip());
            }
            (new Response(null, $error->getMessage(), $error->status, $error->errors, $error->headers))->send();
        } catch (Throwable $error) {
            $this->logger->error('unhandled_request_error', $this->requestId, $error::class);
            $unavailable = $error instanceof \PDOException
                && in_array((int) ($error->errorInfo[1] ?? 0), [1040, 1045, 1049, 2002, 2003, 2006, 2013], true);
            $message = $unavailable ? 'Service temporarily unavailable.'
                : 'An unexpected error occurred. Contact support with the request ID.';
            (new Response(null, $message, $unavailable ? 503 : 500))->send();
        }
    }
}
