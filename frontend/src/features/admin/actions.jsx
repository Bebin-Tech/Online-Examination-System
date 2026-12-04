import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, Copy, GripVertical } from 'lucide-react';
import { api, get, post } from '../../api/client';
import { Button, Dialog } from '../../components/ui/index.js';
import { ExamPicker } from '../../components/admin/AdminUI';
import { useToasts } from '../../store/toasts';

export function examPayload(source, patch = {}) {
  const keys = [
    'title',
    'description',
    'instructions',
    'starts_at',
    'ends_at',
    'duration_minutes',
    'attempt_limit',
    'pass_percentage',
    'marks_per_question',
    'negative_marks',
    'negative_marking_enabled',
    'shuffle_questions',
    'shuffle_options',
    'is_active',
    'status',
  ];
  return { ...Object.fromEntries(keys.map((key) => [key, source[key]])), ...patch };
}
export function questionPayload(source, targetId) {
  return {
    exam_id: Number(targetId),
    subject: source.subject,
    difficulty: source.difficulty,
    prompt: source.prompt,
    explanation: source.explanation,
    marks_override: source.marks_override,
    negative_marks_override: source.negative_marks_override,
    is_active: source.is_active,
    options: source.options.map((option) => ({ text: option.text, is_correct: option.is_correct })),
  };
}
export function ExamQuickActions({ exam, onSaved }) {
  const [action, setAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [count, setCount] = useState(0);
  async function run() {
    setBusy(true);
    setError('');
    try {
      if (action === 'duplicate') {
        const first = await get('/admin/questions', { exam_id: exam.id, per_page: 100 });
        if (first.pagination.total > 100)
          throw new Error(
            'This examination has more than 100 questions. Duplicate settings through the editor and use CSV for the full question set.',
          );
        const { exam: copy } = await post(
          '/admin/exams',
          examPayload(exam, { title: `${exam.title.slice(0, 180)} (copy)`, status: 'draft' }),
        );
        setCreated(copy.id);
        let copied = 0;
        for (const question of first.items.sort((a, b) => a.position - b.position)) {
          await post('/admin/questions', questionPayload(question, copy.id));
          copied++;
          setCount(copied);
        }
        useToasts.getState().add(`Draft copy created with ${copied} questions.`);
      } else {
        await api(
          'PUT',
          `/admin/exams/${exam.id}`,
          examPayload(exam, { status: exam.status === 'published' ? 'draft' : 'published' }),
        );
        useToasts.getState().add('Publication status updated.');
      }
      onSaved();
      setAction(null);
    } catch (failure) {
      setError(failure.message);
      useToasts.getState().add(failure.message, 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        className="text-link"
        onClick={() => {
          setAction('publish');
          setError('');
          setCreated(null);
        }}
      >
        {exam.status === 'published' ? 'Unpublish' : 'Publish'}
      </button>
      <button
        className="text-link"
        onClick={() => {
          setAction('duplicate');
          setError('');
          setCreated(null);
          setCount(0);
        }}
      >
        <Copy size={13} />
        Duplicate
      </button>
      <Dialog
        open={!!action}
        onOpenChange={(open) => {
          if (!open && !busy) setAction(null);
        }}
        title={
          action === 'duplicate'
            ? 'Create a draft copy?'
            : exam.status === 'published'
              ? 'Unpublish examination?'
              : 'Publish examination?'
        }
        description={
          action === 'duplicate'
            ? 'The copy includes settings and up to 100 questions. It stays in draft for review.'
            : 'The server checks the current question set and schedule before changing publication.'
        }
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button loading={busy} disabled={!!error} onClick={run}>
              {action === 'duplicate' ? 'Create draft copy' : 'Confirm publication'}
            </Button>
          </>
        }
      >
        {busy && (
          <p role="status">{action === 'duplicate' ? `${count} questions copied…` : 'Saving…'}</p>
        )}
        {error && (
          <div role="alert" className="admin-callout ui-tone-danger">
            <p>{error} Review the catalogue before repeating this operation.</p>
            {created && <Link to={`/admin/exams/${created}/edit`}>Review draft #{created}</Link>}
          </div>
        )}
      </Dialog>
    </>
  );
}
export function BankBulkActions({ selected, onComplete }) {
  const [target, setTarget] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(0);
  async function copy() {
    setBusy(true);
    setError('');
    let copied = 0;
    try {
      for (const id of selected) {
        const { question } = await get(`/admin/questions/${id}`);
        await post('/admin/questions', questionPayload(question, target));
        copied++;
        setDone(copied);
      }
      useToasts.getState().add(`${copied} questions added to the examination.`);
      setOpen(false);
      onComplete();
    } catch (failure) {
      setError(
        `${copied} copies confirmed. ${failure.message} Inspect the destination before copying again.`,
      );
      useToasts.getState().add('Question copying needs review.', 'error');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="admin-bulk-bar">
      <strong>{selected.length} selected</strong>
      <ExamPicker all={false} label="Add to examination" value={target} onChange={setTarget} />
      <Button
        disabled={!selected.length || !target || selected.length > 50}
        onClick={() => {
          setOpen(true);
          setDone(0);
          setError('');
        }}
      >
        Add selected questions
      </Button>
      <span className="ui-description">
        Up to 50 per operation. Copies retain the correct answer and marking overrides.
      </span>
      <Dialog
        open={open}
        onOpenChange={(value) => {
          if (!busy) setOpen(value);
        }}
        title="Copy these questions?"
        description={`Add ${selected.length} question copies to examination #${target}. Source questions stay unchanged.`}
        footer={
          <>
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button loading={busy} disabled={!!error} onClick={copy}>
              Confirm question copies
            </Button>
          </>
        }
      >
        {busy && <p role="status">{done} copies confirmed…</p>}
        {error && (
          <p className="admin-callout ui-tone-danger" role="alert">
            {error}
          </p>
        )}
        <Link className="text-link" to={`/admin/questions?exam_id=${target}`}>
          Review destination question set
        </Link>
      </Dialog>
    </section>
  );
}
export function QuestionOrder({ items, onSaved }) {
  const [order, setOrder] = useState(
    [...items].sort((a, b) => a.position - b.position || a.id - b.id),
  );
  const [dragged, setDragged] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState(false);
  const slots = [...items]
    .sort((a, b) => a.position - b.position || a.id - b.id)
    .map((item) => item.position);
  function move(from, to) {
    const next = [...order];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    setOrder(next);
    setChanged(true);
  }
  async function save() {
    setBusy(true);
    setError('');
    try {
      for (let i = 0; i < order.length; i++) {
        if (order[i].position !== slots[i])
          await api('PUT', `/admin/questions/${order[i].id}`, { position: slots[i] });
      }
      useToasts.getState().add('Question positions updated.');
      setChanged(false);
      onSaved(order.map((item, index) => ({ id: item.id, position: slots[index] })));
    } catch (failure) {
      setError(
        `${failure.message} Some positions may have changed. Reload and review the order before retrying.`,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="admin-reorder">
      <summary>Arrange displayed questions</summary>
      <p className="ui-description">
        Drag a row or use the move buttons, then save. Displayed questions keep their existing
        position slots. Shuffled attempts may use another order.
      </p>
      <ol>
        {order.map((item, index) => (
          <li
            key={item.id}
            draggable={!busy}
            onDragStart={() => setDragged(index)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              if (dragged !== null && !busy) move(dragged, index);
              setDragged(null);
            }}
          >
            <GripVertical size={16} />
            <span>{item.prompt.slice(0, 60)}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Move question ${index + 1} up`}
              disabled={!index || busy}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp size={15} />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Move question ${index + 1} down`}
              disabled={index === order.length - 1 || busy}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown size={15} />
            </Button>
          </li>
        ))}
      </ol>
      <Button loading={busy} disabled={!changed || !!error} onClick={save}>
        Save question order
      </Button>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
