import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { CheckCircle2, LockKeyhole, Mail } from 'lucide-react';
import { Input, Button } from '../components/ui/index.js';
import { AuthLayout } from '../layouts/AuthLayout';
import { PasswordField, PasswordStrength } from '../features/auth/PasswordField';
import { credentials, email, name, withConfirmation } from '../utils/validation';
import { formError, safeReturn } from '../utils/format';
import { post } from '../api/client';
import { useSession } from '../store/session';
import { useToasts } from '../store/toasts';

const schemas = {
  login: credentials,
  register: withConfirmation({ name, email }),
  forgot: z.object({ email }),
  reset: withConfirmation({}),
};
const copy = {
  login: ['Welcome back.', 'A fresh perspective starts where you left off.', 'Sign in'],
  register: [
    'Your next chapter starts here.',
    'Create your student account. Make room for progress.',
    'Create account',
  ],
  forgot: [
    'Let’s get you back in.',
    'Enter your account email to request a password reset link.',
    'Send reset link',
  ],
  reset: ['A fresh start.', 'Choose a unique password to secure your account.', 'Reset password'],
};
export function AuthPage({ mode }) {
  const session = useSession((state) => state.session);
  const notice = useSession((state) => state.notice);
  const location = useLocation();
  const navigate = useNavigate();
  const [sent, setSent] = useState(false);
  // Capture the fragment before removing it; never forward a reset token to page navigation.
  const [resetToken] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get('token'),
  );
  useEffect(() => {
    if (mode === 'reset' && window.location.hash)
      window.history.replaceState(
        window.history.state,
        '',
        `${window.location.pathname}${window.location.search}`,
      );
  }, [mode]);
  const {
    register,
    handleSubmit,
    setError,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schemas[mode]), defaultValues: { password: '' } });
  const [title, description, button] = copy[mode];
  const invalidReset = mode === 'reset' && !/^[a-f0-9]{64}$/.test(resetToken || '');
  if (session && (mode === 'login' || mode === 'register'))
    return (
      <Navigate
        to={
          session.user.role === 'admin'
            ? '/admin'
            : mode === 'login'
              ? safeReturn(location.state?.returnTo)
              : '/dashboard'
        }
        replace
      />
    );
  async function submit(values) {
    try {
      if (mode === 'login') {
        const value = await post('/auth/login', values);
        useSession.getState().setSession(value);
        navigate(value.user.role === 'student' ? safeReturn(location.state?.returnTo) : '/admin', {
          replace: true,
        });
      } else if (mode === 'register') {
        await post('/auth/register', values);
        useToasts.getState().add('Account created. Sign in to get started.');
        navigate('/login', { replace: true });
      } else if (mode === 'forgot') {
        const recovery = await post('/auth/forgot-password', values);
        setSent(recovery?.delivery || 'email');
      } else {
        await post('/auth/reset-password', { ...values, token: resetToken });
        useSession.getState().clear();
        useToasts.getState().add('Password reset. Sign in with your new password.');
        navigate('/login', { replace: true });
      }
    } catch (error) {
      formError(error, setError);
    }
  }
  return (
    <AuthLayout>
      <span className="portal-eyebrow">
        {mode === 'register'
          ? 'BEGIN WITH CONFIDENCE'
          : mode === 'login'
            ? 'YOUR LEARNING WORKSPACE'
            : 'ACCOUNT RECOVERY'}
      </span>
      <h1>{title}</h1>
      <p className="portal-auth-description">{description}</p>
      {notice && mode === 'login' && (
        <p className="ui-callout ui-tone-warning" role="status">
          {notice}
        </p>
      )}
      {invalidReset ? (
        <div className="portal-auth-success">
          <LockKeyhole size={28} />
          <h2>Request a new link</h2>
          <p>
            This reset link is missing or invalid. Reset links can only be used once and expire
            after a limited time.
          </p>
          <Button asChild>
            <Link to="/forgot-password">Request reset link</Link>
          </Button>
        </div>
      ) : sent ? (
        <div className="portal-auth-success" role="status">
          <CheckCircle2 size={32} />
          <h2>{sent === 'administrator' ? 'Your next step' : 'Check your inbox'}</h2>
          <p>
            {sent === 'administrator'
              ? 'Contact your examination administrator to verify your identity and receive a password reset link. Automatic email is not configured for this site.'
              : 'If this email belongs to an active account, a reset link will be sent. Check your inbox and spam folder.'}
          </p>
          <Button asChild variant="secondary">
            <Link to="/login">Return to sign in</Link>
          </Button>
        </div>
      ) : (
        <form
          className="portal-auth-fields"
          onSubmit={handleSubmit(submit)}
          noValidate
          aria-label={
            mode === 'login'
              ? 'Sign in'
              : mode === 'register'
                ? 'Create student account'
                : 'Password recovery'
          }
        >
          {errors.root && (
            <p className="ui-callout ui-tone-danger" role="alert">
              {errors.root.message}
            </p>
          )}
          {mode === 'register' && (
            <Input
              label="Full name"
              autoComplete="name"
              {...register('name')}
              error={errors.name}
              maxLength={120}
              required
            />
          )}
          {mode !== 'reset' && (
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              {...register('email')}
              error={errors.email}
              maxLength={254}
              required
            />
          )}
          {mode !== 'forgot' && (
            <PasswordField
              registration={register('password')}
              error={errors.password}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              hint={
                mode !== 'login' ? 'At least 12 characters; at most 72 UTF-8 bytes.' : undefined
              }
            />
          )}
          {(mode === 'register' || mode === 'reset') && (
            <>
              <PasswordStrength value={watch('password')} />
              <PasswordField
                label="Confirm password"
                registration={register('password_confirmation')}
                error={errors.password_confirmation}
                autoComplete="new-password"
              />
            </>
          )}
          {mode === 'login' && (
            <div className="portal-forgot-link">
              <Link to="/forgot-password">Forgot password?</Link>
            </div>
          )}
          <Button type="submit" size="lg" loading={isSubmitting} className="portal-auth-submit">
            {button}
          </Button>
          {mode === 'register' && (
            <p className="portal-form-note">
              <LockKeyhole size={14} /> Your account is for student access. Administrator accounts
              are managed separately.
            </p>
          )}
          {mode === 'forgot' && (
            <p className="portal-form-note">
              <Mail size={16} /> We’ll show the recovery options available for this portal.
            </p>
          )}
        </form>
      )}
      <p className="portal-auth-switch">
        {mode === 'login' ? (
          <>
            New to the portal? <Link to="/register">Create an account</Link>
          </>
        ) : mode === 'register' ? (
          <>
            Already have an account? <Link to="/login">Sign in</Link>
          </>
        ) : (
          <>
            Remember your password? <Link to="/login">Sign in</Link>
          </>
        )}
      </p>
    </AuthLayout>
  );
}
