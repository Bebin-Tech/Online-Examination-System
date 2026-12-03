import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { api, post } from '../api/client';
import { Alert, Field, PageTitle } from '../components/UI';
import { useSession } from '../store/session';
import { useToasts } from '../store/toasts';
import { name, withConfirmation } from '../utils/validation';
import { date, formError } from '../utils/format';

export function Profile() {
  const session = useSession((state) => state.session);
  const profile = useForm({
    resolver: zodResolver(z.object({ name })),
    defaultValues: { name: session.user.name },
  });
  const passwords = useForm({
    resolver: zodResolver(
      withConfirmation({ current_password: z.string().min(1, 'Enter your current password.') }),
    ),
  });
  async function saveProfile(values) {
    try {
      const { user } = await api('PATCH', '/auth/me', values);
      useSession.getState().mergeSession({ user });
      profile.reset({ name: user.name });
      useToasts.getState().add('Profile updated.');
    } catch (error) {
      formError(error, profile.setError);
    }
  }
  async function changePassword(values) {
    try {
      const replacement = await post('/auth/change-password', values);
      useSession.getState().setSession(replacement);
      passwords.reset();
      useToasts.getState().add('Password changed. Your other sessions have been signed out.');
    } catch (error) {
      formError(error, passwords.setError);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="YOUR ACCOUNT"
        title={session.user.role === 'student' ? 'My profile' : 'Administrator account'}
      >
        Keep your details up to date and your account secure.
      </PageTitle>
      <div className="profile-grid">
        <section className="panel">
          <h2>Personal details</h2>
          <p className="muted mt-2 mb-6">Member since {date(session.user.created_at)}</p>
          <form noValidate onSubmit={profile.handleSubmit(saveProfile)}>
            {profile.formState.errors.root && (
              <Alert>{profile.formState.errors.root.message}</Alert>
            )}
            <Field
              label="Full name"
              registration={profile.register('name')}
              error={profile.formState.errors.name}
              autoComplete="name"
              maxLength={120}
            />
            <Field
              label="Email address"
              value={session.user.email}
              readOnly
              hint="Your sign-in email is managed by the institution."
            />
            <button
              className="btn btn-primary"
              disabled={profile.formState.isSubmitting || !profile.formState.isDirty}
            >
              {profile.formState.isSubmitting ? 'Saving…' : 'Save details'}
            </button>
          </form>
        </section>
        <section className="panel">
          <h2>Change password</h2>
          <p className="muted mt-2 mb-6">
            Use at least 12 characters. Changing your password revokes your other sessions.
          </p>
          <form noValidate onSubmit={passwords.handleSubmit(changePassword)}>
            {passwords.formState.errors.root && (
              <Alert>{passwords.formState.errors.root.message}</Alert>
            )}
            <Field
              label="Current password"
              type="password"
              autoComplete="current-password"
              registration={passwords.register('current_password')}
              error={passwords.formState.errors.current_password}
            />
            <Field
              label="New password"
              type="password"
              autoComplete="new-password"
              registration={passwords.register('password')}
              error={passwords.formState.errors.password}
              hint="At least 12 characters, at most 72 UTF-8 bytes."
            />
            <Field
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              registration={passwords.register('password_confirmation')}
              error={passwords.formState.errors.password_confirmation}
            />
            <button className="btn btn-primary" disabled={passwords.formState.isSubmitting}>
              {passwords.formState.isSubmitting ? 'Updating…' : 'Update password'}
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
