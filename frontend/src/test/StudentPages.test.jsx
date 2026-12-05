import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { ThemeProvider } from '../components/shared/ThemeProvider';
import { Dashboard } from '../pages/Dashboard';
import { Exams, ExamDetails } from '../pages/Exams';
import { Results, ResultDetails } from '../pages/Results';
import { Profile } from '../pages/Profile';
import { Leaderboard } from '../pages/Leaderboard';
import { StudentExamCard } from '../features/student/components';
import { get, post, api } from '../api/client';
import { useSession } from '../store/session';
import {
  previewUser,
  previewExams,
  previewResults,
  previewResult,
} from '../features/student/preview';
import { elapsedTime, subjectPerformance } from '../features/student/metrics';

vi.mock('../api/client', () => ({
  get: vi.fn(),
  post: vi.fn(),
  api: vi.fn(),
  client: { defaults: {} },
}));
vi.mock('../components/shared/ChartCard', () => ({
  ChartCard: ({ title, data = [], description }) => (
    <section aria-label={title}>
      <h3>{title}</h3>
      <p>{description}</p>
      <p>{data.length} chart records</p>
    </section>
  ),
}));
const session = () => ({
  access_token: 'isolated-test-token',
  expires_at: '2099-01-01T00:00:00Z',
  user: { ...previewUser },
});
const list = (items, page = 1, total = items.length, per_page = 9) => ({
  items,
  pagination: { page, per_page, total, total_pages: Math.ceil(total / per_page) },
  server_now: new Date().toISOString(),
  expirations_pending: false,
});
function mount(element, path = '/', route = '/') {
  const router = createMemoryRouter(
    [
      { path: route, element },
      { path: '/attempts/900', element: <h1>Attempt started</h1> },
      { path: '/attempts/202', element: <h1>Attempt resumed</h1> },
    ],
    { initialEntries: [path] },
  );
  render(
    <ThemeProvider>
      <div className="cep">
        <RouterProvider router={router} />
      </div>
    </ThemeProvider>,
  );
  return router;
}
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  useSession.setState({ session: session(), ready: true, notice: '' });
  get.mockImplementation(async (url, params) => {
    if (url === '/my-stats')
      return {
        completed_attempts: 6,
        passed_attempts: 5,
        average_percentage: '71.25',
        best_percentage: '93.00',
        pass_rate: '83.33',
      };
    if (url === '/exams')
      return list(
        previewExams().filter(
          (item) => !params?.availability || item.availability === params.availability,
        ),
        params?.page || 1,
      );
    if (/^\/exams\/\d+$/.test(url))
      return {
        exam: previewExams().find((item) => item.id === Number(url.split('/').pop())),
        server_now: new Date().toISOString(),
      };
    if (url === '/my-results') return list(previewResults(), params?.page || 1, 6, 10);
    if (/^\/attempts\/\d+\/result$/.test(url)) return previewResult(url.split('/')[2]);
    throw new Error(`Unexpected test request ${url}`);
  });
});

describe('Student dashboard and catalogue', () => {
  it('shows every subject on mixed exam cards', () => {
    mount(
      <StudentExamCard exam={{ ...previewExams()[0], subjects: ['Accountancy', 'Economics'] }} />,
    );
    expect(screen.getByText('Accountancy')).toBeInTheDocument();
    expect(screen.getByText('Economics')).toBeInTheDocument();
    expect(screen.queryByText('Mixed subjects')).not.toBeInTheDocument();
  });
  it('saves explicit privacy consent and withdrawal to the server', async () => {
    api.mockImplementation(async (_method, _path, values) => ({
      user: { ...previewUser, ...values },
    }));
    mount(<Profile />);
    const user = userEvent.setup();
    const sharing = screen.getByRole('checkbox', { name: /Show me on leaderboards/ });
    expect(sharing).not.toBeChecked();
    await user.click(sharing);
    await user.click(screen.getByRole('button', { name: 'Save privacy preference' }));
    await waitFor(() => expect(useSession.getState().session.user.leaderboard_opt_in).toBe(true));
    expect(api).toHaveBeenLastCalledWith('PATCH', '/auth/me', { leaderboard_opt_in: true });
    await user.click(sharing);
    await user.click(screen.getByRole('button', { name: 'Save privacy preference' }));
    await waitFor(() => expect(useSession.getState().session.user.leaderboard_opt_in).toBe(false));
    expect(api).toHaveBeenLastCalledWith('PATCH', '/auth/me', { leaderboard_opt_in: false });
  });
  it('shows the full server leaderboard page and fetches the next page', async () => {
    get.mockResolvedValue({
      ...list(
        Array.from({ length: 20 }, (_, index) => ({
          rank: index + 1,
          display_name: `Learner ${index + 1}`,
          attempts: 2,
          average_percentage: '75.00',
          best_percentage: '90.00',
          is_you: false,
        })),
        1,
        25,
        20,
      ),
      opted_in: false,
      your_rank: null,
    });
    mount(<Leaderboard />, '/leaderboard', '/leaderboard');
    expect(await screen.findByText('Learner 20')).toBeInTheDocument();
    expect(screen.getByText(/Your profile is private/)).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith(
        '/leaderboard',
        { page: 2, per_page: 20 },
        expect.any(AbortSignal),
      ),
    );
  });
  it('uses the server best score and separately requests active attempts', async () => {
    mount(<Dashboard />);
    expect(await screen.findByText('93%')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue exam' })).toHaveAttribute(
      'href',
      '/attempts/202',
    );
    expect(get).toHaveBeenCalledWith(
      '/exams',
      { per_page: 4, availability: 'in_progress' },
      expect.any(AbortSignal),
    );
    expect(screen.queryByText(/rank|streak/i)).not.toBeInTheDocument();
  });
  it('shows an honest empty dashboard without fabricated trend or scores', async () => {
    get.mockImplementation(async (url) =>
      url === '/my-stats'
        ? {
            completed_attempts: 0,
            passed_attempts: 0,
            average_percentage: null,
            best_percentage: null,
            pass_rate: null,
          }
        : list([]),
    );
    mount(<Dashboard />);
    expect(
      await screen.findByRole('heading', { name: 'Your progress starts here' }),
    ).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(3);
    expect(
      screen.getAllByRole('heading', { name: 'No exams open right now' }).length,
    ).toBeGreaterThan(0);
  });
  it('offers retry after a failed dashboard load', async () => {
    get.mockRejectedValueOnce(new Error('Connection interrupted'));
    mount(<Dashboard />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Connection interrupted');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('93%')).toBeInTheDocument();
  });
  it('preserves subject filters when requesting the second server page', async () => {
    get.mockImplementation(async (url, params) =>
      url === '/exams' ? list([previewExams()[0]], params.page, 20) : null,
    );
    const router = mount(<Exams />, '/exams?subject=Accountancy', '/exams');
    await screen.findByText('Accountancy foundations');
    await userEvent.click(screen.getByRole('button', { name: 'Next', exact: true }));
    await waitFor(() =>
      expect(get).toHaveBeenLastCalledWith(
        '/exams',
        { page: 2, per_page: 9, subject: 'Accountancy' },
        expect.any(AbortSignal),
      ),
    );
    expect(router.state.location.search).toContain('page=2');
    expect(router.state.location.search).toContain('subject=Accountancy');
  });
  it('resets pagination when changing a server filter', async () => {
    get.mockImplementation(async (url, params) =>
      url === '/exams' ? list([], params.page) : null,
    );
    const router = mount(<Exams />, '/exams?page=3', '/exams');
    await screen.findByRole('heading', { name: 'No matching exams' });
    await userEvent.selectOptions(screen.getByLabelText('Subject'), 'Banking');
    await waitFor(() => expect(router.state.location.search).toBe('?subject=Banking'));
  });
  it('persists the list view and opens a drawer without starting an exam', async () => {
    const user = userEvent.setup();
    mount(<Exams />);
    await screen.findByText('Accountancy foundations');
    await user.click(screen.getByRole('button', { name: 'List view' }));
    expect(JSON.parse(localStorage.getItem('commerce.ui.student.exams.view'))).toBe('list');
    await user.click(screen.getAllByRole('button', { name: 'View details' })[0]);
    expect(
      await screen.findByRole('dialog', { name: 'Accountancy foundations' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Read full instructions' })).toHaveAttribute(
      'href',
      '/exams/1',
    );
    expect(post).not.toHaveBeenCalled();
  });
  it('requires agreement and explicit confirmation before starting, then keeps the replacement session', async () => {
    const user = userEvent.setup();
    post.mockResolvedValue({
      attempt: { id: 900 },
      session: { ...session(), access_token: 'replacement-test-token' },
    });
    mount(<ExamDetails />, '/exams/1', '/exams/:id');
    const start = await screen.findByRole('button', { name: 'Start exam' });
    expect(start).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /I agree to the exam rules/ }));
    await user.click(start);
    expect(post).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Begin exam' }));
    expect(await screen.findByRole('heading', { name: 'Attempt started' })).toBeInTheDocument();
    expect(post).toHaveBeenCalledExactlyOnceWith('/exams/1/start');
    expect(useSession.getState().session.access_token).toBe('replacement-test-token');
  });
  it('resumes an existing attempt without consuming another start request', async () => {
    mount(<ExamDetails />, '/exams/2', '/exams/:id');
    const resume = await screen.findByRole('link', { name: 'Resume exam' });
    await userEvent.click(resume);
    expect(await screen.findByRole('heading', { name: 'Attempt resumed' })).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
  it('keeps unavailable exams disabled after agreeing to rules', async () => {
    mount(<ExamDetails />, '/exams/5', '/exams/:id');
    await screen.findByRole('button', { name: 'Not open yet' });
    await userEvent.click(screen.getByRole('checkbox', { name: /I agree to the exam rules/ }));
    expect(screen.getByRole('button', { name: 'Not open yet' })).toBeDisabled();
    expect(post).not.toHaveBeenCalled();
  });
  it('disables starting when the browser reports offline', async () => {
    const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    mount(<ExamDetails />, '/exams/1', '/exams/:id');
    await screen.findByRole('button', { name: 'Start exam' });
    await userEvent.click(screen.getByRole('checkbox', { name: /I agree to the exam rules/ }));
    expect(screen.getByRole('button', { name: 'Start exam' })).toBeDisabled();
    expect(screen.getByText('Offline')).toBeInTheDocument();
    online.mockRestore();
  });
});

describe('Student results and account settings', () => {
  it('shows server-paginated results and scopes sorting to the displayed page', async () => {
    mount(<Results />);
    expect(
      await screen.findByRole('table', { name: 'Completed exam attempts' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Sorting applies to the current page.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Score', exact: true }));
    expect(screen.getByRole('columnheader', { name: 'Score' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
  });
  it('never exposes an answer review for an unsubmitted attempt', async () => {
    get.mockRejectedValue({ status: 409, message: 'Attempt is active' });
    mount(<ResultDetails />, '/attempts/101/result', '/attempts/:id/result');
    expect(await screen.findByRole('link', { name: 'Resume exam' })).toHaveAttribute(
      'href',
      '/attempts/101',
    );
    expect(screen.queryByText('Correct answer')).not.toBeInTheDocument();
  });
  it('filters the review and preserves negative deductions and correct answers', async () => {
    const user = userEvent.setup();
    mount(<ResultDetails />, '/attempts/101/result', '/attempts/:id/result');
    await screen.findByRole('heading', { name: 'Look a little closer.' });
    await user.click(screen.getByRole('button', { name: 'Wrong', exact: true }));
    expect(screen.getByText('1 of 8 questions shown')).toBeInTheDocument();
    const summary = screen.getByText(/principle 7/).closest('summary');
    await user.click(summary);
    expect(screen.getByText('Correct answer')).toBeInTheDocument();
    expect(screen.getByText('Your answer')).toBeInTheDocument();
    expect(summary).toHaveTextContent('-0.25 marks');
    expect(screen.getByRole('link', { name: 'Retake exam' })).toHaveAttribute('href', '/exams/1');
  });
  it('expands current review answers for printing then restores their closed state', async () => {
    mount(<ResultDetails />, '/attempts/101/result', '/attempts/:id/result');
    await screen.findByRole('heading', { name: 'Look a little closer.' });
    const details = screen.getByText('Which statement best describes an asset?').closest('details');
    expect(details.open).toBe(false);
    act(() => window.dispatchEvent(new Event('beforeprint')));
    expect(details.open).toBe(true);
    act(() => window.dispatchEvent(new Event('afterprint')));
    expect(details.open).toBe(false);
  });
  it('updates the profile through the existing PATCH endpoint', async () => {
    const user = userEvent.setup();
    api.mockResolvedValue({ user: { ...previewUser, name: 'Maya Shah' } });
    mount(<Profile />);
    const field = screen.getByRole('textbox', { name: 'Full name' });
    await user.clear(field);
    await user.type(field, 'Maya Shah');
    await user.click(screen.getByRole('button', { name: 'Save details' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith('PATCH', '/auth/me', { name: 'Maya Shah' }),
    );
    expect(useSession.getState().session.user.name).toBe('Maya Shah');
  });
  it('validates password confirmation before any password request', async () => {
    mount(<Profile />);
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText('Current password', { exact: true }),
      'Existing test passphrase',
    );
    await user.type(
      screen.getByLabelText('New password', { exact: true }),
      'New test passphrase 9!',
    );
    await user.type(
      screen.getByLabelText('Confirm new password', { exact: true }),
      'Different test passphrase',
    );
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    expect(await screen.findByText('Passwords must match.')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
  it('replaces the active session after a successful password change', async () => {
    post.mockResolvedValue({ ...session(), access_token: 'changed-test-token' });
    mount(<Profile />);
    const user = userEvent.setup();
    await user.type(
      screen.getByLabelText('Current password', { exact: true }),
      'Existing test passphrase',
    );
    for (const label of ['New password', 'Confirm new password'])
      await user.type(screen.getByLabelText(label, { exact: true }), 'New test passphrase 9!');
    await user.click(screen.getByRole('button', { name: 'Update password' }));
    await waitFor(() =>
      expect(useSession.getState().session.access_token).toBe('changed-test-token'),
    );
    expect(post).toHaveBeenCalledWith('/auth/change-password', {
      current_password: 'Existing test passphrase',
      password: 'New test passphrase 9!',
      password_confirmation: 'New test passphrase 9!',
    });
    expect(screen.getByLabelText('New password', { exact: true })).toHaveValue('');
  });
  it('weights subject percentages by marks rather than averaging percentages', () => {
    expect(
      subjectPerformance([
        { subjects: [{ subject: 'Accountancy', score: '8', max_score: '10' }] },
        { subjects: [{ subject: 'Accountancy', score: '-1', max_score: '2' }] },
      ])[0].value,
    ).toBe(58.33);
  });
  it('caps displayed elapsed time at the deadline for delayed expiry finalization', () => {
    expect(
      elapsedTime({
        started_at: '2026-12-04T10:00:00Z',
        deadline_at: '2026-12-04T10:30:00Z',
        submitted_at: '2026-12-04T11:00:00Z',
      }),
    ).toBe('30m 00s');
  });
});
