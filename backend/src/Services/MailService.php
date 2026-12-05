<?php

declare(strict_types=1);

namespace App\Services;

use App\Config\Config;
use PHPMailer\PHPMailer\PHPMailer;
use RuntimeException;
use App\Utils\PrivateStorage;

final class MailService
{
    public function __construct(private readonly Config $config)
    {
    }

    public function passwordReset(string $email, string $token): void
    {
        if ($this->config->string('MAIL_TRANSPORT') === 'manual') {
            throw new RuntimeException('Automatic mail is not configured; use the verified operator recovery flow.');
        }
        // A fragment avoids sending the reset token in HTTP access logs or referrers.
        $link = rtrim($this->config->string('FRONTEND_URL', 'http://localhost:5173'), '/')
            . '/reset-password#token=' . rawurlencode($token);
        $minutes = (int) ceil($this->config->integer('RESET_TTL_SECONDS', 1800, 300, 3600) / 60);
        $mail = new PHPMailer(true);
        $mail->CharSet = 'UTF-8';
        $mail->setFrom(
            $this->config->string('MAIL_FROM_ADDRESS', 'no-reply@example.test'),
            $this->config->string('MAIL_FROM_NAME', 'Commerce Examinations')
        );
        $mail->addAddress($email);
        $mail->Subject = 'Reset your Commerce Examinations password';
        $mail->Body = "Use this link within {$minutes} minutes to reset your password:\n\n{$link}\n\n"
            . "If you did not request a reset, ignore this email. Never share this link.\n";
        if ($this->config->string('MAIL_TRANSPORT') === 'resend') {
            (new ResendMailer($this->config))->send($email, $mail->Subject, $mail->Body, $token);
            return;
        }
        if ($this->config->string('MAIL_TRANSPORT') === 'brevo') {
            (new BrevoMailer($this->config))->send($email, $mail->Subject, $mail->Body, $token);
            return;
        }
        if ($this->config->string('MAIL_TRANSPORT', 'file') === 'file') {
            if ($this->config->isProduction()) {
                throw new RuntimeException('File mail is disabled in production.');
            }
            $directory = PrivateStorage::directory($this->config, 'mail');
            $mail->preSend();
            $path = $directory . '/' . bin2hex(random_bytes(16)) . '.eml';
            if (file_put_contents($path, $mail->getSentMIMEMessage(), LOCK_EX) === false) {
                throw new RuntimeException('Cannot write local mail.');
            }
            chmod($path, 0600);
            return;
        }
        $mail->isSMTP();
        $mail->Host = $this->config->string('SMTP_HOST');
        $mail->Port = $this->config->integer('SMTP_PORT', 587, 1, 65535);
        $mail->SMTPSecure = $this->config->string('SMTP_ENCRYPTION', 'tls');
        $mail->SMTPAuth = $this->config->string('SMTP_USERNAME') !== '';
        $mail->Username = $this->config->string('SMTP_USERNAME');
        $mail->Password = $this->config->string('SMTP_PASSWORD');
        $mail->Timeout = 10;
        $mail->SMTPDebug = 0;
        $mail->send();
    }
}
