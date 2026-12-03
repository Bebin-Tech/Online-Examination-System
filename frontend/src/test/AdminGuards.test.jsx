import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AdminOnly, Protected } from '../routes/SessionBoundary';
import { useSession } from '../store/session';

afterEach(() => useSession.getState().clear());
function renderGuard(role) {
  useSession.setState({ session: role ? { user: { role } } : null, ready: true });
  render(
    <RouterProvider
      router={createMemoryRouter(
        [
          {
            element: <Protected />,
            children: [
              {
                element: <AdminOnly />,
                children: [{ path: '/admin', element: <h1>Admin workspace</h1> }],
              },
            ],
          },
          { path: '/dashboard', element: <h1>Student workspace</h1> },
          { path: '/login', element: <h1>Sign in</h1> },
        ],
        { initialEntries: ['/admin'] },
      )}
    />,
  );
}
describe('Admin route isolation', () => {
  it('sends anonymous visitors to sign in', async () => {
    renderGuard(null);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });
  it('redirects Students without rendering Admin content', async () => {
    renderGuard('student');
    expect(await screen.findByRole('heading', { name: 'Student workspace' })).toBeInTheDocument();
    expect(screen.queryByText('Admin workspace')).not.toBeInTheDocument();
  });
  it('allows authenticated Administrators', async () => {
    renderGuard('admin');
    expect(await screen.findByRole('heading', { name: 'Admin workspace' })).toBeInTheDocument();
  });
});
