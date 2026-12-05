<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Models\User;
use App\Services\AuthService;
use App\Services\RateLimiter;
use App\Utils\Request;
use App\Utils\Response;
use App\Utils\Validator;

final class AuthController
{
    public function __construct(private readonly AuthService $auth, private readonly RateLimiter $limiter)
    {
    }

    public function register(Request $request): Response
    {
        $this->limiter->consume(
            'register:ip:' . $request->ip(),
            $request->config->integer('REGISTER_IP_LIMIT', 10, 1, 1000)
        );
        $data = $request->json();
        Validator::only($data, ['name', 'email', 'password', 'password_confirmation']);
        $name = Validator::name($data['name'] ?? null);
        $email = Validator::email($data['email'] ?? null);
        $password = Validator::password($data);
        return new Response($this->auth->register($name, $email, $password), 'Account created. Please log in.', 201);
    }

    public function login(Request $request): Response
    {
        $data = $request->json();
        Validator::only($data, ['email', 'password']);
        $email = Validator::email($data['email'] ?? null);
        $password = Validator::loginPassword($data['password'] ?? null);
        return new Response($this->auth->login($email, $password, $request->ip()), 'Logged in.');
    }

    public function me(Request $request): Response
    {
        return new Response(['user' => User::publicProfile($request->user)]);
    }

    public function updateProfile(Request $request): Response
    {
        $data = $request->json();
        Validator::only($data, ['name', 'leaderboard_opt_in']);
        if ($data === []) {
            Validator::fail(['profile' => ['Provide a name or leaderboard preference.']]);
        }
        if (
            array_key_exists('leaderboard_opt_in', $data)
            && (!is_bool($data['leaderboard_opt_in']) || $request->user['role'] !== 'student')
        ) {
            Validator::fail(['leaderboard_opt_in' => ['Use a boolean preference for a student account.']]);
        }
        return new Response(
            $this->auth->updateProfile(
                $request->user,
                array_key_exists('name', $data) ? Validator::name($data['name']) : null,
                $data['leaderboard_opt_in'] ?? null
            ),
            'Profile updated.'
        );
    }

    public function changePassword(Request $request): Response
    {
        $data = $request->json();
        Validator::only($data, ['current_password', 'password', 'password_confirmation']);
        $current = Validator::loginPassword($data['current_password'] ?? null, 'current_password');
        $new = Validator::password($data);
        return new Response(
            $this->auth->changePassword($request->user, $current, $new),
            'Password changed. Other sessions have been revoked.'
        );
    }

    public function forgotPassword(Request $request): Response
    {
        $data = $request->json();
        Validator::only($data, ['email']);
        $this->auth->forgotPassword(Validator::email($data['email'] ?? null), $request->ip());
        if ($request->config->string('MAIL_TRANSPORT') === 'manual') {
            return new Response(
                ['delivery' => 'administrator'],
                'Contact the examination administrator to verify your identity and receive a reset link.',
                202
            );
        }
        return new Response(null, 'If an active account exists, password reset instructions will be sent.', 202);
    }

    public function resetPassword(Request $request): Response
    {
        $data = $request->json();
        Validator::only($data, ['token', 'password', 'password_confirmation']);
        if (!is_string($data['token'] ?? null)) {
            Validator::fail(['token' => ['A reset token is required.']]);
        }
        $this->auth->resetPassword($data['token'], Validator::password($data), $request->ip());
        return new Response(null, 'Password reset. Please log in with your new password.');
    }
}
