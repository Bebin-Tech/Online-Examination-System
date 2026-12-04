import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminImport } from '../pages/admin/Import';
import { client } from '../api/client';
import { csvTemplate } from '../utils/admin';

vi.mock('../api/client', () => ({ client: { post: vi.fn() } }));
vi.mock('../components/admin/AdminUI', () => ({
  ExamPicker: ({ value, onChange, disabled }) => (
    <label>
      Examination
      <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        <option value="1">Commerce practice</option>
      </select>
    </label>
  ),
}));
const preview = {
  valid: true,
  row_count: 1,
  errors: [],
  rows: [
    {
      row: 2,
      question: {
        prompt: 'What is an asset?',
        subject: 'Accountancy',
        difficulty: 'easy',
        options: [{ text: 'Resource', is_correct: true }],
      },
    },
  ],
};
beforeEach(() => client.post.mockReset());
async function start() {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/admin/questions/import?exam_id=1']}>
      <AdminImport />
    </MemoryRouter>,
  );
  await user.upload(
    screen.getByLabelText('CSV file'),
    new File([csvTemplate], 'questions.csv', { type: 'text/csv' }),
  );
  await screen.findByRole('heading', { name: 'Map your columns' });
  return user;
}
describe('CSV import review boundary', () => {
  it('uploads multipart preview and requires confirmation before commit', async () => {
    client.post
      .mockResolvedValueOnce({ data: { data: preview } })
      .mockResolvedValueOnce({ data: { data: { imported: 1 } } });
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Validate and preview' }));
    await screen.findByRole('heading', { name: 'Preview · 1 rows' });
    expect(client.post.mock.calls[0][1].get('mode')).toBe('preview');
    expect(client.post.mock.calls[0][1].get('file')).toBeInstanceOf(File);
    expect(client.post.mock.calls[0][2].headers['Content-Type']).toBeUndefined();
    await user.click(screen.getByRole('button', { name: 'Import validated questions' }));
    expect(client.post).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Confirm import', exact: true }));
    await waitFor(() => expect(client.post).toHaveBeenCalledTimes(2));
    expect(client.post.mock.calls[1][1].get('mode')).toBe('commit');
  });
  it('shows row-level errors without offering a commit', async () => {
    const invalid = Object.assign(new Error('CSV validation failed.'), {
      response: { data: { data: { valid: false, row_count: 1, rows: [] } } },
      fields: { rows: [{ row: 2, errors: { correct_option: ['Use A, B, C, or D.'] } }] },
    });
    client.post.mockRejectedValueOnce(invalid);
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Validate and preview' }));
    expect(await screen.findByText('CSV row 2:')).toBeInTheDocument();
    expect(screen.getByText(/Use A, B, C, or D/)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Import validated questions' }),
    ).not.toBeInTheDocument();
  });
  it('blocks a blind retry after an uncertain commit response', async () => {
    client.post
      .mockResolvedValueOnce({ data: { data: preview } })
      .mockRejectedValueOnce(new Error('Network lost'));
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Validate and preview' }));
    await user.click(await screen.findByRole('button', { name: 'Import validated questions' }));
    await user.click(screen.getByRole('button', { name: 'Confirm import', exact: true }));
    expect(
      await screen.findByText(/The import response could not be confirmed/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Validate and preview' })).toBeDisabled();
    expect(client.post).toHaveBeenCalledTimes(2);
  });
  it('invalidates a valid preview when the chosen file changes', async () => {
    client.post.mockResolvedValueOnce({ data: { data: preview } });
    const user = await start();
    await user.click(screen.getByRole('button', { name: 'Validate and preview' }));
    await screen.findByRole('heading', { name: 'Preview · 1 rows' });
    await user.upload(
      screen.getByLabelText('CSV file'),
      new File([csvTemplate], 'changed.csv', { type: 'text/csv' }),
    );
    expect(
      screen.queryByRole('button', { name: 'Import validated questions' }),
    ).not.toBeInTheDocument();
  });
});
