import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { LockKeyhole, ShieldCheck, UserRound } from 'lucide-react';
import { api, post } from '../api/client';
import { Avatar, Badge, Button, Card, Checkbox, Input } from '../components/ui/index.js';
import { ThemePreference } from '../components/shared/Navigation';
import { PageHeading } from '../features/student/components';
import { PasswordField, PasswordStrength } from '../features/auth/PasswordField';
import { useSession } from '../store/session';
import { useToasts } from '../store/toasts';
import { name, withConfirmation } from '../utils/validation';
import { date, formError } from '../utils/format';

export function Profile() {
  const session = useSession((state) => state.session);
  const privacy = useForm({
    resolver: zodResolver(z.object({ leaderboard_opt_in: z.boolean() })),
    defaultValues: { leaderboard_opt_in: session.user.leaderboard_opt_in === true },
  });
  async function savePrivacy(values) {
    try {
      const { user } = await api('PATCH', '/auth/me', values);
      useSession.getState().mergeSession({ user });
      privacy.reset({ leaderboard_opt_in: user.leaderboard_opt_in });
      useToasts
        .getState()
        .add(
          user.leaderboard_opt_in
            ? 'Leaderboard sharing enabled.'
            : 'Your profile is hidden from leaderboards.',
        );
    } catch (error) {
      formError(error, privacy.setError);
    }
  }
  const profile = useForm({
    resolver: zodResolver(z.object({ name })),
    defaultValues: { name: session.user.name },
  });
  const passwords = useForm({
    resolver: zodResolver(
      withConfirmation({ current_password: z.string().min(1, 'Enter your current password.') }),
    ),
    defaultValues: { current_password: '', password: '', password_confirmation: '' },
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
    <div className="student-page">
      <PageHeading
        eyebrow="YOUR SPACE. YOUR PREFERENCES."
        title={session.user.role === 'student' ? 'Profile & settings' : 'Administrator account'}
        description="Keep your details up to date and make the portal feel like yours."
      />
      <Card className="student-profile-banner">
        <Avatar name={session.user.name} size="lg" />
        <div>
          <h2>{session.user.name}</h2>
          <p>{session.user.email}</p>
          <Badge tone="primary">
            {session.user.role === 'student' ? 'Student' : 'Administrator'}
          </Badge>
        </div>
        <span className="student-description">
          {session.user.created_at
            ? `Member since ${date(session.user.created_at)}`
            : 'Your exam workspace'}
        </span>
      </Card>
      <div className="student-profile-grid">
        <div className="student-profile-column">
          {session.user.role === 'student' && (
            <Card>
              <h2>Leaderboard privacy</h2>
              <p className="student-description">
                Participation is optional and off by default. Your institution can still access your
                academic records.
              </p>
              <form
                className="student-form"
                onSubmit={privacy.handleSubmit(savePrivacy)}
                noValidate
              >
                {privacy.formState.errors.root && (
                  <p role="alert" className="ui-callout ui-tone-danger">
                    {privacy.formState.errors.root.message}
                  </p>
                )}
                <Checkbox
                  label="Show me on leaderboards"
                  description="Share my display name, average score, best score and completed attempt count with other signed-in students. I can turn this off at any time."
                  {...privacy.register('leaderboard_opt_in')}
                />
                <Button
                  type="submit"
                  disabled={!privacy.formState.isDirty}
                  loading={privacy.formState.isSubmitting}
                >
                  Save privacy preference
                </Button>
                <Link to="/leaderboard">View leaderboard</Link>
              </form>
            </Card>
          )}
          <Card>
            <div className="student-section-heading">
              <h2>Personal details</h2>
              <UserRound size={21} />
            </div>
            <p className="student-description">Your name appears on your exam records.</p>
            <form className="student-form" noValidate onSubmit={profile.handleSubmit(saveProfile)}>
              {profile.formState.errors.root && (
                <p className="ui-callout ui-tone-danger" role="alert">
                  {profile.formState.errors.root.message}
                </p>
              )}
              <Input
                label="Full name"
                {...profile.register('name')}
                error={profile.formState.errors.name}
                autoComplete="name"
                maxLength={120}
              />
              <Input
                label="Email address"
                value={session.user.email}
                readOnly
                hint="Your sign-in email is managed by the institution."
              />
              <Button
                type="submit"
                loading={profile.formState.isSubmitting}
                disabled={!profile.formState.isDirty}
              >
                Save details
              </Button>
            </form>
          </Card>
          <Card>
            <div className="student-section-heading">
              <h2>A little more you.</h2>
            </div>
            <p className="student-description student-spaced-bottom">
              Choose your preferred appearance. System follows your device setting.
            </p>
            <ThemePreference />
          </Card>
        </div>
        <Card>
          <div className="student-section-heading">
            <h2>Change password</h2>
            <LockKeyhole size={21} />
          </div>
          <p className="student-description">
            Use a unique password. Changing it signs out your other sessions.
          </p>
          <form
            className="student-form"
            noValidate
            onSubmit={passwords.handleSubmit(changePassword)}
          >
            {passwords.formState.errors.root && (
              <p className="ui-callout ui-tone-danger" role="alert">
                {passwords.formState.errors.root.message}
              </p>
            )}
            <PasswordField
              label="Current password"
              registration={passwords.register('current_password')}
              error={passwords.formState.errors.current_password}
              autoComplete="current-password"
            />
            <PasswordField
              label="New password"
              registration={passwords.register('password')}
              error={passwords.formState.errors.password}
              autoComplete="new-password"
              hint="At least 12 characters; at most 72 UTF-8 bytes."
            />
            <PasswordStrength value={passwords.watch('password')} />
            <PasswordField
              label="Confirm new password"
              registration={passwords.register('password_confirmation')}
              error={passwords.formState.errors.password_confirmation}
              autoComplete="new-password"
            />
            <Button type="submit" loading={passwords.formState.isSubmitting}>
              Update password
            </Button>
            <p className="student-form-note">
              <ShieldCheck size={16} /> Your current session stays signed in after a successful
              password change.
            </p>
          </form>
        </Card>
      </div>
    </div>
  );
}
