import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthPage } from '../pages/Auth';
import { post } from '../api/client';
import { ThemeProvider } from '../components/shared/ThemeProvider';
import { useSession } from '../store/session';

vi.mock('../api/client', () => ({ post: vi.fn() }));

beforeEach(() => {
  useSession.setState({ session: null, notice: null });
  vi.clearAllMocks();
});

async function requestRecovery(result) {
  post.mockResolvedValue(result);
  render(
    <MemoryRouter>
      <ThemeProvider>
        <AuthPage mode="forgot" />
      </ThemeProvider>
    </MemoryRouter>,
  );
  const user = userEvent.setup();
  await user.type(screen.getByRole('textbox', { name: 'Email address' }), 'student@example.test');
  await user.click(screen.getByRole('button', { name: 'Send reset link' }));
}

it('shows administrator verification instructions without claiming email delivery in manual mode', async () => {
  await requestRecovery({ delivery: 'administrator' });
  expect(await screen.findByText(/Contact your examination administrator/)).toBeInTheDocument();
  expect(screen.queryByText(/Check your inbox/)).not.toBeInTheDocument();
  expect(post).toHaveBeenCalledWith('/auth/forgot-password', { email: 'student@example.test' });
});

it('preserves the non-enumerating email acknowledgement for configured email delivery', async () => {
  await requestRecovery(null);
  expect(await screen.findByText(/If this email belongs to an active account/)).toBeInTheDocument();
  expect(screen.queryByText(/Contact your examination administrator/)).not.toBeInTheDocument();
});
