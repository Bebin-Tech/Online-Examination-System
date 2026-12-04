import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { Button, ConfirmDialog, Dialog, Input, Tabs } from '../components/ui/index.js';
import {
  CountdownTimer,
  DataTable,
  FileDropzone,
  QuestionNavigator,
  ThemeProvider,
  ThemeToggle,
} from '../components/shared';
import { themeKey, useTheme } from '../store/theme';

function mount(content) {
  return render(
    <MemoryRouter>
      <ThemeProvider>
        <div className="cep">{content}</div>
      </ThemeProvider>
    </MemoryRouter>,
  );
}
beforeEach(() => {
  localStorage.clear();
  useTheme.setState({ preference: 'light', resolved: 'light' });
});

describe('Commerce UI foundations', () => {
  it('connects an input to its visible label and validation message', () => {
    mount(<Input label="Email address" error={{ message: 'Enter a valid email.' }} />);
    const input = screen.getByLabelText('Email address');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Enter a valid email.');
  });
  it('keeps a loading action labeled and prevents duplicate activation', async () => {
    const onClick = vi.fn();
    mount(
      <Button loading onClick={onClick}>
        Save answers
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save answers' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
  it('prevents activation of a disabled link-style button', async () => {
    const activate = vi.fn();
    mount(
      <Button asChild disabled onClick={activate}>
        <a href="#next">Continue to exam</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'Continue to exam' });
    expect(link).toHaveAttribute('aria-disabled', 'true');
    expect(link).toHaveAttribute('tabindex', '-1');
    await userEvent.click(link);
    expect(activate).not.toHaveBeenCalled();
  });
  it('opens a labeled dialog and restores focus on Escape', async () => {
    const user = userEvent.setup();
    mount(
      <Dialog
        title="Exam instructions"
        description="Review the examination rules."
        trigger={<Button>Read instructions</Button>}
      >
        <p>Your timer starts when you begin.</p>
      </Dialog>,
    );
    const trigger = screen.getByRole('button', { name: 'Read instructions' });
    await user.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Exam instructions' })).toHaveAccessibleDescription(
      'Review the examination rules.',
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });
  it('keeps failed confirmations open with an actionable error', async () => {
    const user = userEvent.setup();
    const confirm = vi.fn().mockRejectedValue(new Error('The record could not be removed.'));
    function Example() {
      const [open, setOpen] = useState(true);
      return (
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="Remove examination?"
          description="Existing results will be preserved."
          confirmLabel="Remove examination"
          onConfirm={confirm}
          destructive
        />
      );
    }
    mount(<Example />);
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Remove examination' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The record could not be removed.');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
  it('supports arrow-key navigation between tabs', async () => {
    const user = userEvent.setup();
    mount(
      <Tabs
        items={[
          { value: 'one', label: 'Available', content: 'Available examinations' },
          { value: 'two', label: 'Upcoming', content: 'Upcoming examinations' },
        ]}
      />,
    );
    screen.getByRole('tab', { name: 'Available' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Upcoming' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Upcoming examinations');
  });
  it('persists the selected theme and updates the root token scope', async () => {
    mount(<ThemeToggle />);
    await userEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem(themeKey)).toBe('dark');
    expect(screen.getByRole('button', { name: 'Switch to light mode' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
  it('sorts and paginates local data without dropping record identity', async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    mount(
      <DataTable
        caption="Results"
        rows={[
          { id: 1, name: 'First', score: 80 },
          { id: 2, name: 'Second', score: 40 },
          { id: 3, name: 'Third', score: 90 },
        ]}
        columns={[
          { key: 'name', label: 'Name' },
          { key: 'score', label: 'Score', sortable: true },
        ]}
        pageSize={2}
        onRowClick={open}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Score' }));
    expect(screen.getByRole('columnheader', { name: 'Score' })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    const rows = within(screen.getByRole('table')).getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Second');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Third' }));
    expect(open).toHaveBeenCalledWith({ id: 3, name: 'Third', score: 90 });
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
  });
  it('validates CSV selection before handing a file to the importer', async () => {
    const user = userEvent.setup();
    const onFileChange = vi.fn();
    mount(<FileDropzone file={null} onFileChange={onFileChange} maxBytes={32} />);
    const input = screen.getByLabelText('Upload question CSV', { selector: 'input' });
    await user.upload(input, new File(['a'.repeat(40)], 'oversized.csv', { type: 'text/csv' }));
    expect(screen.getByRole('alert')).toHaveTextContent('or smaller');
    expect(onFileChange).not.toHaveBeenCalled();
    await user.upload(input, new File(['subject,question'], 'questions.csv', { type: 'text/csv' }));
    expect(onFileChange).toHaveBeenCalledOnce();
    expect(onFileChange.mock.calls[0][0].name).toBe('questions.csv');
  });
  it('recovers from stale preferences that hide every table column', () => {
    localStorage.setItem('commerce.ui.changed.hidden', JSON.stringify(['name']));
    mount(
      <DataTable
        caption="Students"
        rows={[{ id: 1, name: 'Test Student' }]}
        columns={[{ key: 'name', label: 'Name' }]}
        preferenceKey="changed"
      />,
    );
    expect(screen.getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(screen.getByText('Test Student')).toBeInTheDocument();
  });
  it('does not expire an unloaded timer, and emits only once at zero', () => {
    const expire = vi.fn();
    const view = mount(<CountdownTimer remainingMs={null} onExpire={expire} />);
    expect(expire).not.toHaveBeenCalled();
    view.rerender(<CountdownTimer remainingMs={0} onExpire={expire} />);
    view.rerender(<CountdownTimer remainingMs={-50} onExpire={expire} />);
    expect(expire).toHaveBeenCalledOnce();
    expect(screen.getByRole('timer')).toHaveTextContent('00:00');
  });
  it('labels answered, marked and current questions independently of color', async () => {
    const select = vi.fn();
    mount(
      <QuestionNavigator
        questions={[{ id: 10, answered: true, marked: true }, { id: 20 }]}
        currentIndex={0}
        onSelect={select}
      />,
    );
    expect(
      screen.getByRole('button', { name: 'Question 1, answered, marked for review' }),
    ).toHaveAttribute('aria-current', 'step');
    await userEvent.click(screen.getByRole('button', { name: 'Question 2, unanswered' }));
    expect(select).toHaveBeenCalledWith(1);
  });
});
