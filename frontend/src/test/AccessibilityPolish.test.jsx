import { StrictMode, useRef, useState } from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { Button, ConfirmDialog, Dialog, Drawer, Input } from '../components/ui/index.js';
import { routeTitle, usePageTitle } from '../hooks/usePageTitle';

describe('controlled dialog keyboard focus', () => {
  it.each([Dialog, Drawer, ConfirmDialog])(
    'restores the ordinary opener after closing %s in StrictMode',
    async (Component) => {
      const user = userEvent.setup();
      function Example() {
        const [open, setOpen] = useState(false);
        return (
          <>
            <Button onClick={() => setOpen(true)}>Open review</Button>
            <Component
              open={open}
              onOpenChange={setOpen}
              title="Review"
              description="Review the saved answers."
              onConfirm={async () => {}}
            >
              <p>Review content</p>
            </Component>
          </>
        );
      }
      render(
        <StrictMode>
          <Example />
        </StrictMode>,
      );
      const opener = screen.getByRole('button', { name: 'Open review' });
      await user.click(opener);
      expect(
        screen.getByRole(Component === ConfirmDialog ? 'alertdialog' : 'dialog'),
      ).toBeVisible();
      await user.keyboard('{Escape}');
      await waitFor(() => expect(opener).toHaveFocus());
      // A second opening must capture the opener again rather than an unmounted dialog control.
      await user.click(opener);
      await user.keyboard('{Escape}');
      await waitFor(() => expect(opener).toHaveFocus());
    },
  );
  it('honors an examination-specific focus destination', async () => {
    const user = userEvent.setup();
    function Example() {
      const heading = useRef(null);
      const [open, setOpen] = useState(false);
      return (
        <>
          <h2 ref={heading} tabIndex={-1}>
            Question two
          </h2>
          <Button onClick={() => setOpen(true)}>Open questions</Button>
          <Drawer
            open={open}
            onOpenChange={setOpen}
            title="Questions"
            description="Question navigation"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              heading.current.focus();
            }}
          />
        </>
      );
    }
    render(<Example />);
    await user.click(screen.getByRole('button', { name: 'Open questions' }));
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Question two' })).toHaveFocus(),
    );
  });
});
it('preserves custom field guidance alongside validation help', () => {
  render(
    <>
      <p id="extra-guidance">Use your college email.</p>
      <Input label="Email" error="Enter a valid address." aria-describedby="extra-guidance" />
    </>,
  );
  expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(
    'Use your college email. Enter a valid address.',
  );
});
it('updates the tab title on navigation and keeps record IDs and query strings out of titles', async () => {
  function Metadata() {
    usePageTitle();
    return <Link to="/attempts/202/result?student=private">See result</Link>;
  }
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/dashboard']}>
      <Routes>
        <Route path="*" element={<Metadata />} />
      </Routes>
    </MemoryRouter>,
  );
  expect(document.title).toBe('Student dashboard | Commerce Exam Portal');
  await user.click(screen.getByRole('link', { name: 'See result' }));
  expect(document.title).toBe('Examination result | Commerce Exam Portal');
  expect(document.title).not.toMatch(/202|private/);
  expect(routeTitle('/admin/questions/9/edit')).toBe('Edit question');
  expect(routeTitle('/unrecognized')).toBe('Page not found');
});
