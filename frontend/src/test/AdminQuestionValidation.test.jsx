import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdminQuestionEditor } from '../pages/admin/Questions';
import { get, post } from '../api/client';

vi.mock('../api/client', () => ({ api: vi.fn(), get: vi.fn(), post: vi.fn() }));
vi.mock('../components/admin/AdminUI', async (importOriginal) => ({
  ...(await importOriginal()),
  ExamPicker: ({ value, onChange }) => (
    <label>
      Examination
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="1">QA examination</option>
      </select>
    </label>
  ),
}));

beforeEach(() => {
  post.mockReset();
  get.mockResolvedValue({ items: [], pagination: { total: 0 } });
});

it('explains duplicate options, blocks creation, and saves after correction', async () => {
  post.mockResolvedValue({ question: { id: 1 } });
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/admin/questions/new?exam_id=1']}>
      <Routes>
        <Route path="/admin/questions/new" element={<AdminQuestionEditor />} />
        <Route path="/admin/questions" element={<h1>Saved question library</h1>} />
      </Routes>
    </MemoryRouter>,
  );
  await user.type(await screen.findByLabelText('Question text'), 'What is an asset?');
  for (const [letter, value] of [
    ['A', 'Resource'],
    ['B', 'Resource'],
    ['C', 'Expense'],
    ['D', 'Income'],
  ]) {
    await user.type(screen.getByLabelText(`Option ${letter}`), value);
  }
  await user.click(screen.getByRole('button', { name: 'Save question' }));
  expect(await screen.findByText('All four options must be distinct.')).toBeVisible();
  expect(post).not.toHaveBeenCalled();
  await user.clear(screen.getByLabelText('Option B'));
  await user.type(screen.getByLabelText('Option B'), 'Liability');
  await user.click(screen.getByRole('button', { name: 'Save question' }));
  await screen.findByRole('heading', { name: 'Saved question library' });
  await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
  expect(post).toHaveBeenCalledWith(
    '/admin/questions',
    expect.objectContaining({
      exam_id: 1,
      options: [
        { text: 'Resource', is_correct: true },
        { text: 'Liability', is_correct: false },
        { text: 'Expense', is_correct: false },
        { text: 'Income', is_correct: false },
      ],
    }),
  );
});
