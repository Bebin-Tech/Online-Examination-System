import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Brand, Field, Alert } from '../components/UI';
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
  login: ['Welcome back.', 'Sign in to continue your learning journey.', 'Sign in'],
  register: ['Your next chapter starts here.', 'Create your Student account.', 'Create account'],
  forgot: [
    'A fresh start.',
    'Enter your email to request a password reset link.',
    'Send reset link',
  ],
  reset: [
    'Choose a new password.',
    'Use a strong password you have not used elsewhere.',
    'Reset password',
  ],
};
export function AuthPage({ mode }) {
  const session = useSession((state) => state.session);
  const notice = useSession((state) => state.notice);
  const location = useLocation();
  const navigate = useNavigate();
  const [sent, setSent] = useState(false);
  // Read before clearing the fragment. StrictMode may run the initializer twice, but effects run later.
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
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schemas[mode]) });
  const [title, description, button] = copy[mode];
  const invalidReset = mode === 'reset' && !/^[a-f0-9]{64}$/.test(resetToken || '');
  if (session && (mode === 'login' || mode === 'register'))
    return <Navigate to={session.user.role === 'student' ? '/dashboard' : '/admin'} replace />;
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
    <div className="auth-page">
      <aside className="auth-story">
        <Brand />
        <div>
          <p className="eyebrow">FOCUS ON WHAT'S NEXT</p>
          <h2>
            A stronger grasp.
            <br />A clearer future.
          </h2>
          <p>
            From your first journal entry to your next big idea. Make every examination a step
            forward.
          </p>
        </div>
        <span>ACCOUNTANCY · ECONOMICS · BUSINESS & MORE</span>
      </aside>
      <main className="auth-main">
        <div className="auth-mobile-brand">
          <Brand />
        </div>
        <div className="auth-card">
          <p className="eyebrow">COMMERCE CAMPUS</p>
          <h1>{title}</h1>
          <p className="muted mb-7">{description}</p>
          {notice && mode === 'login' && <Alert tone="info">{notice}</Alert>}
          {invalidReset ? (
            <Alert>
              This reset link is missing or invalid.{' '}
              <Link to="/forgot-password" className="text-link">
                Request a new link
              </Link>
              .
            </Alert>
          ) : sent ? (
            <Alert tone="success">
              {sent === 'administrator'
                ? 'Contact your examination administrator to verify your identity and receive a password reset link. Automatic email is not configured for this site.'
                : 'If this email belongs to an active account, a reset link will be sent. Check your inbox and spam folder.'}{' '}
              <Link className="text-link" to="/login">
                Return to sign in
              </Link>
              .
            </Alert>
          ) : (
            <form onSubmit={handleSubmit(submit)} noValidate>
              {errors.root && <Alert>{errors.root.message}</Alert>}
              {mode === 'register' && (
                <Field
                  label="Full name"
                  autoComplete="name"
                  registration={register('name')}
                  error={errors.name}
                  maxLength={120}
                />
              )}
              {mode !== 'reset' && (
                <Field
                  label="Email address"
                  type="email"
                  autoComplete="email"
                  registration={register('email')}
                  error={errors.email}
                />
              )}
              {mode !== 'forgot' && (
                <Field
                  label="Password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  registration={register('password')}
                  error={errors.password}
                  hint={
                    mode !== 'login' ? 'At least 12 characters, at most 72 UTF-8 bytes.' : undefined
                  }
                />
              )}
              {(mode === 'register' || mode === 'reset') && (
                <Field
                  label="Confirm password"
                  type="password"
                  autoComplete="new-password"
                  registration={register('password_confirmation')}
                  error={errors.password_confirmation}
                />
              )}
              {mode === 'login' && (
                <div className="text-right mb-5">
                  <Link to="/forgot-password" className="text-link">
                    Forgot password?
                  </Link>
                </div>
              )}
              <button className="btn btn-primary w-full" disabled={isSubmitting}>
                {isSubmitting ? 'Please wait…' : button}
              </button>
            </form>
          )}
          <p className="auth-switch">
            {mode === 'login' ? (
              <>
                New here? <Link to="/register">Create an account</Link>
              </>
            ) : (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            )}
          </p>
          <Link to="/" className="muted text-sm">
            Back to campus home
          </Link>
        </div>
      </main>
    </div>
  );
}
