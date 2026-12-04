import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, MemoryRouter } from 'react-router-dom';
import { ThemeProvider } from '../components/shared/ThemeProvider';
import { AuthPage } from '../pages/Auth';
import { Layout } from '../components/Layout';
import { SessionBoundary } from '../routes/SessionBoundary';
import { StatusPage } from '../pages/StatusPage';
import { post, get } from '../api/client';
import { useSession } from '../store/session';

vi.mock('../api/client', () => ({ post: vi.fn(), get: vi.fn() }));
beforeEach(() => {
  vi.clearAllMocks();
  useSession.getState().clear();
  window.history.replaceState({}, '', '/');
});
function auth(mode, returnTo) {
  return render(
    <ThemeProvider>
      <RouterProvider
        router={createMemoryRouter(
          [
            { path: '/', element: <AuthPage mode={mode} /> },
            { path: '/login', element: <h1>Signed out destination</h1> },
            { path: '/dashboard', element: <h1>Student destination</h1> },
            { path: '/exams/7', element: <h1>Exam destination</h1> },
            { path: '/admin', element: <h1>Admin destination</h1> },
          ],
          { initialEntries: [{ pathname: '/', state: { returnTo } }] },
        )}
      />
    </ThemeProvider>,
  );
}
async function credentials(user) {
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'student@example.test');
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'An existing test passphrase',
  );
}
it('validates sign-in locally and focuses the first invalid field', async () => {
  const user = userEvent.setup();
  auth('login');
  await user.click(screen.getByRole('button', { name: 'Sign in', exact: true }));
  expect(await screen.findByText('Enter a valid email address.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Email address' })).toHaveFocus();
  expect(post).not.toHaveBeenCalled();
});
it('preserves a safe return destination after student login', async () => {
  const user = userEvent.setup();
  post.mockResolvedValue({
    access_token: 'test-only',
    user: { name: 'Test Student', role: 'student' },
  });
  auth('login', '/exams/7');
  await credentials(user);
  await user.click(screen.getByRole('button', { name: 'Sign in', exact: true }));
  expect(await screen.findByRole('heading', { name: 'Exam destination' })).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('/auth/login', {
    email: 'student@example.test',
    password: 'An existing test passphrase',
  });
});
it('routes administrators to their own workspace despite a student return path', async () => {
  const user = userEvent.setup();
  post.mockResolvedValue({
    access_token: 'test-only',
    user: { name: 'Test Admin', role: 'admin' },
  });
  auth('login', '/exams/7');
  await credentials(user);
  await user.click(screen.getByRole('button', { name: 'Sign in', exact: true }));
  expect(await screen.findByRole('heading', { name: 'Admin destination' })).toBeInTheDocument();
});
it('keeps server field errors and rate-limit guidance visible', async () => {
  const user = userEvent.setup();
  post.mockRejectedValue({
    message: 'Sign in temporarily locked.',
    fields: { email: ['Check your email.'] },
    retryAfter: 30,
  });
  auth('login');
  await credentials(user);
  await user.click(screen.getByRole('button', { name: 'Sign in', exact: true }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Wait 30 seconds');
  expect(screen.getByText('Check your email.')).toBeInTheDocument();
});
it('validates confirmation and shows a strength hint before registration', async () => {
  const user = userEvent.setup();
  auth('register');
  await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Test Student');
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'student@example.test');
  await user.type(
    screen.getByLabelText('Password', { exact: true }),
    'A unique test passphrase 7!',
  );
  await user.type(
    screen.getByLabelText('Confirm password', { exact: true }),
    'Different test passphrase',
  );
  await user.click(screen.getByRole('button', { name: 'Create account', exact: true }));
  expect(await screen.findByText('Passwords must match.')).toBeInTheDocument();
  expect(screen.getByRole('progressbar', { name: 'Password strength' })).toHaveAttribute(
    'aria-valuenow',
    '100',
  );
  expect(post).not.toHaveBeenCalled();
});
it('submits the unchanged registration contract and returns to sign in', async () => {
  const user = userEvent.setup();
  post.mockResolvedValue({});
  auth('register');
  await user.type(screen.getByRole('textbox', { name: 'Full name' }), 'Test Student');
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'student@example.test');
  for (const label of ['Password', 'Confirm password'])
    await user.type(screen.getByLabelText(label, { exact: true }), 'A unique test passphrase 7!');
  await user.click(screen.getByRole('button', { name: 'Create account', exact: true }));
  expect(
    await screen.findByRole('heading', { name: 'Signed out destination' }),
  ).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('/auth/register', {
    name: 'Test Student',
    email: 'student@example.test',
    password: 'A unique test passphrase 7!',
    password_confirmation: 'A unique test passphrase 7!',
  });
});
it('blocks a missing reset token without sending a request', () => {
  auth('reset');
  expect(screen.getByRole('heading', { name: 'Request a new link' })).toBeInTheDocument();
  expect(screen.queryByLabelText('Password', { exact: true })).not.toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});
it('removes the reset fragment and submits its token only to the reset endpoint', async () => {
  const token = 'a'.repeat(64);
  window.history.replaceState({}, '', `/#token=${token}`);
  const user = userEvent.setup();
  post.mockResolvedValue({});
  auth('reset');
  expect(window.location.hash).toBe('');
  for (const label of ['Password', 'Confirm password'])
    await user.type(screen.getByLabelText(label, { exact: true }), 'A unique test passphrase 7!');
  await user.click(screen.getByRole('button', { name: 'Reset password', exact: true }));
  expect(
    await screen.findByRole('heading', { name: 'Signed out destination' }),
  ).toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('/auth/reset-password', {
    password: 'A unique test passphrase 7!',
    password_confirmation: 'A unique test passphrase 7!',
    token,
  });
});
it('toggles password visibility without submitting or losing its value', async () => {
  const user = userEvent.setup();
  auth('login');
  await user.type(screen.getByLabelText('Password', { exact: true }), 'Example test value');
  await user.click(screen.getByRole('button', { name: 'Show password', exact: true }));
  expect(screen.getByLabelText('Password', { exact: true })).toHaveAttribute('type', 'text');
  expect(screen.getByLabelText('Password', { exact: true })).toHaveValue('Example test value');
  expect(post).not.toHaveBeenCalled();
});
it('keeps examination routes free of application navigation', () => {
  useSession.setState({ session: { user: { name: 'Test Student', role: 'student' } } });
  render(
    <ThemeProvider>
      <RouterProvider
        router={createMemoryRouter(
          [
            {
              element: <Layout />,
              children: [{ path: '/attempts/4', element: <h1>Active examination</h1> }],
            },
          ],
          { initialEntries: ['/attempts/4'] },
        )}
      />
    </ThemeProvider>,
  );
  expect(screen.getByRole('heading', { name: 'Active examination' })).toBeInTheDocument();
  expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Open profile menu' })).not.toBeInTheDocument();
});
it('shows a session-expired dialog and keeps sign in reachable', async () => {
  useSession.setState({ notice: 'Your session ended.', ready: true });
  render(
    <ThemeProvider>
      <RouterProvider
        router={createMemoryRouter([
          {
            element: <SessionBoundary />,
            children: [
              { path: '/', element: <p>Public content</p> },
              { path: '/login', element: <h1>Sign in destination</h1> },
            ],
          },
        ])}
      />
    </ThemeProvider>,
  );
  const dialog = screen.getByRole('dialog', { name: 'Your session has ended' });
  await userEvent.click(within(dialog).getByRole('link', { name: 'Continue to sign in' }));
  expect(await screen.findByRole('heading', { name: 'Sign in destination' })).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(get).not.toHaveBeenCalled();
});
it('gives unknown and forbidden pages explicit recovery destinations', () => {
  render(
    <ThemeProvider>
      <MemoryRouter>
        <StatusPage status={403} />
      </MemoryRouter>
    </ThemeProvider>,
  );
  expect(
    screen.getByRole('heading', { name: 'This space needs different access.' }),
  ).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Return home' })).toHaveAttribute('href', '/');
});
