<?php

declare(strict_types=1);

use App\Controllers\AuthController;
use App\Controllers\HealthController;
use App\Controllers\StudentController;
use App\Controllers\AdminController;
use App\Middleware\AuthMiddleware;
use App\Utils\Router;

return static function (
    Router $router,
    AuthController $auth,
    HealthController $health,
    AuthMiddleware $middleware,
    StudentController $student,
    AdminController $admin
): void {
    $authenticated = [[$middleware, 'authenticate']];
    $router->add('GET', '/health', [$health, 'show']);
    $router->add('POST', '/auth/register', [$auth, 'register']);
    $router->add('POST', '/auth/login', [$auth, 'login']);
    $router->add('GET', '/auth/me', [$auth, 'me'], $authenticated);
    $router->add('PATCH', '/auth/me', [$auth, 'updateProfile'], $authenticated);
    $router->add('POST', '/auth/change-password', [$auth, 'changePassword'], $authenticated);
    $router->add('POST', '/auth/forgot-password', [$auth, 'forgotPassword']);
    $router->add('POST', '/auth/reset-password', [$auth, 'resetPassword']);
    $studentOnly = [$middleware->role('student')];
    $router->add('GET', '/exams', [$student, 'exams'], $studentOnly);
    $router->add('GET', '/exams/{id}', [$student, 'exam'], $studentOnly);
    $router->add('POST', '/exams/{id}/start', [$student, 'start'], $studentOnly);
    $router->add('GET', '/attempts/{id}', [$student, 'resume'], $studentOnly);
    $router->add('GET', '/attempts/{id}/integrity', [$student, 'integrity'], $studentOnly);
    $router->add('POST', '/attempts/{id}/events', [$student, 'events'], $studentOnly);
    $router->add('PUT', '/attempts/{id}/answer', [$student, 'answer'], $studentOnly);
    $router->add('POST', '/attempts/{id}/submit', [$student, 'submit'], $studentOnly);
    $router->add('GET', '/attempts/{id}/result', [$student, 'result'], $studentOnly);
    $router->add('GET', '/my-results', [$student, 'results'], $studentOnly);
    $router->add('GET', '/my-stats', [$student, 'stats'], $studentOnly);
    $router->add('GET', '/leaderboard', [$student, 'leaderboard'], $studentOnly);
    $adminOnly = [$middleware->role('admin')];
    $router->add('GET', '/admin/exams', [$admin, 'exams'], $adminOnly);
    $router->add('POST', '/admin/exams', [$admin, 'createExam'], $adminOnly);
    $router->add('GET', '/admin/exams/{id}', [$admin, 'exam'], $adminOnly);
    $router->add('PUT', '/admin/exams/{id}', [$admin, 'updateExam'], $adminOnly);
    $router->add('DELETE', '/admin/exams/{id}', [$admin, 'deleteExam'], $adminOnly);
    $router->add('GET', '/admin/questions', [$admin, 'questions'], $adminOnly);
    $router->add('POST', '/admin/questions', [$admin, 'createQuestion'], $adminOnly);
    $router->add('POST', '/admin/questions/import-csv', [$admin, 'importCsv'], $adminOnly);
    $router->add('GET', '/admin/questions/{id}', [$admin, 'question'], $adminOnly);
    $router->add('PUT', '/admin/questions/{id}', [$admin, 'updateQuestion'], $adminOnly);
    $router->add('DELETE', '/admin/questions/{id}', [$admin, 'deleteQuestion'], $adminOnly);
    $router->add('GET', '/admin/results', [$admin, 'results'], $adminOnly);
    $router->add('GET', '/admin/results/export', [$admin, 'export'], $adminOnly);
    $router->add('GET', '/admin/results/{id}', [$admin, 'review'], $adminOnly);
    $router->add('GET', '/admin/students', [$admin, 'students'], $adminOnly);
    $router->add('PATCH', '/admin/students/{id}', [$admin, 'activate'], $adminOnly);
    $router->add('GET', '/admin/stats', [$admin, 'stats'], $adminOnly);
    $router->add('GET', '/admin/audit-logs', [$admin, 'audits'], $adminOnly);
};
