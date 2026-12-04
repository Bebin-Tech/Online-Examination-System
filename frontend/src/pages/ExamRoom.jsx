import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Flag, CloudUpload, Clock3 } from 'lucide-react';
import { useAttempt } from '../hooks/useAttempt';
import { useIntegrity } from '../hooks/useIntegrity';
import { IntegrityPanel } from '../components/IntegrityPanel';
import { Alert, Badge, Failure, Loading, Modal } from '../components/UI';
import { clock, number } from '../utils/format';
import { useToasts } from '../store/toasts';

export function ExamRoom() {
  const { id } = useParams();
  const [state, engine] = useAttempt(id);
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [reloadConfirm, setReloadConfirm] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const scope = useRef(null);
  const autoStarted = useRef(false);
  const allowNavigation = useRef(false);
  const navigate = useNavigate();
  const { attempt, remaining } = state;
  const active = attempt?.status === 'in_progress' && !state.result;
  const integrity = useIntegrity(
    id,
    !!active && remaining > 0 && !state.submitting && !finalizing,
    scope,
  );
  const submitExam = useCallback(
    async (automatic = false) => {
      setFinalizing(true);
      try {
        // Activity delivery is best effort: never delay a deadline save or grading
        // behind a slow logging request. The queue retains its own retry state.
        integrity.queue.flush().catch(() => {});
        return await engine.submit(automatic || engine.getSnapshot().remaining <= 0);
      } finally {
        setFinalizing(false);
      }
    },
    [engine, integrity.queue],
  );
  const blocker = useBlocker(() => active && !allowNavigation.current);
  useEffect(() => {
    function beforeUnload(event) {
      if (engine.getSnapshot().dirtyCount) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [engine]);
  useEffect(() => {
    if (state.result || (attempt && attempt.status !== 'in_progress')) {
      allowNavigation.current = true;
      if (state.lostUnsaved)
        useToasts
          .getState()
          .add(
            'Time ended. A final save could not be confirmed; the result shows only answers the server received.',
            'warning',
          );
      navigate(`/attempts/${id}/result`, { replace: true });
    }
  }, [state.result, state.lostUnsaved, attempt, id, navigate]);
  useEffect(() => {
    if (active && remaining === 0 && !autoStarted.current) {
      autoStarted.current = true;
      setConfirm(false);
      submitExam(true).catch(() => {});
    }
  }, [active, remaining, submitExam]);
  if (state.loading) return <Loading text="Restoring your saved examination…" />;
  if (state.error) return <Failure error={state.error} retry={() => engine.load()} />;
  if (!attempt) return null;
  const question = attempt.questions[Math.min(index, attempt.questions.length - 1)];
  const answered = attempt.questions.filter((value) => value.selected_option_id != null).length;
  const reviewed = attempt.questions.filter((value) => value.marked_for_review).length;
  const locked = !active || remaining <= 0 || state.submitting || state.conflict || finalizing;
  function move(next) {
    setIndex(next);
    if (state.dirtyCount && !locked) engine.flush().catch(() => {});
  }
  async function leave() {
    try {
      await engine.flush();
      await integrity.queue.flush().catch(() => {});
      allowNavigation.current = true;
      blocker.proceed();
    } catch {
      blocker.reset();
    }
  }
  return (
    <div ref={scope}>
      <div className="exam-heading">
        <div>
          <p className="eyebrow">ATTEMPT {attempt.attempt_number} · EXAMINATION IN PROGRESS</p>
          <h1>{attempt.exam.title}</h1>
        </div>
        <div
          className={`timer ${remaining < 60000 ? 'timer-urgent' : ''}`}
          role="timer"
          aria-label="Time remaining"
          aria-live="off"
        >
          <Clock3 size={22} />
          <div>
            <span>TIME REMAINING</span>
            <strong>{clock(remaining)}</strong>
          </div>
        </div>
      </div>
      <div className="save-bar">
        <span className={state.dirtyCount || state.saveError ? 'unsaved' : 'saved'}>
          {state.saving ? <CloudUpload size={17} /> : <CheckCircle2 size={17} />}
          {state.saving
            ? 'Saving answers…'
            : state.conflict
              ? 'Save conflict — review required'
              : state.dirtyCount
                ? `${state.dirtyCount} unsaved change${state.dirtyCount > 1 ? 's' : ''}`
                : 'All answers saved'}
        </span>
        <span>
          {answered} of {attempt.questions.length} answered
        </span>
        {state.dirtyCount > 0 && (
          <button
            className="text-link"
            disabled={state.saving || state.submitting || state.conflict || remaining === 0}
            onClick={() => engine.flush().catch(() => {})}
          >
            Save now
          </button>
        )}
      </div>
      {remaining === 0 && (
        <Alert tone="warning">
          Time is up. Answering is closed.{' '}
          {state.submitting
            ? 'Submitting your saved answers…'
            : 'If submission did not complete, retry below. Your server deadline remains in effect.'}
        </Alert>
      )}
      {state.saveError && (
        <Alert
          action={
            state.conflict && remaining > 0 ? (
              <button className="btn btn-outline" onClick={() => setReloadConfirm(true)}>
                Reload server's saved version
              </button>
            ) : (
              <button
                className="btn btn-outline"
                disabled={state.saving || state.submitting}
                onClick={() =>
                  remaining === 0
                    ? submitExam(true).catch(() => {})
                    : engine
                        .flush()
                        .then(() => engine.refresh())
                        .catch(() => {})
                }
              >
                {remaining === 0 ? 'Retry submission' : 'Retry save / connection'}
              </button>
            )
          }
        >
          {state.saveError.message}
          {state.saveError.retryAfter > 0 &&
            ` Wait ${state.saveError.retryAfter} seconds before retrying.`}
          {state.dirtyCount > 0 && ' Your unsaved changes remain in this tab. Keep it open.'}
        </Alert>
      )}
      <div className="exam-room-grid">
        <section className="panel question-panel" aria-labelledby="question-title">
          <div className="question-meta">
            <span className="eyebrow">
              QUESTION {index + 1} OF {attempt.questions.length}
            </span>
            <Badge>{question.subject}</Badge>
          </div>
          <h2 id="question-title" className="question-prompt">
            {question.prompt}
          </h2>
          <p className="muted text-sm mb-6">
            {number(question.marks)} marks ·{' '}
            {Number(question.negative_marks)
              ? `${number(question.negative_marks)} deducted for a wrong answer`
              : 'No negative marking'}
          </p>
          <fieldset disabled={locked}>
            <legend className="sr-only">Choose one answer for question {index + 1}</legend>
            <div className="answer-options">
              {question.options.map((option, optionIndex) => (
                <label
                  key={option.id}
                  className={`answer-option ${question.selected_option_id === option.id ? 'selected' : ''}`}
                >
                  <input
                    type="radio"
                    name={`question-${question.id}`}
                    checked={question.selected_option_id === option.id}
                    onChange={() => engine.edit(question.id, { selected_option_id: option.id })}
                  />
                  <span className="option-letter" aria-hidden="true">
                    {String.fromCharCode(65 + optionIndex)}
                  </span>
                  <span>{option.text}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <div className="question-tools">
            <button
              className={`btn btn-plain ${question.marked_for_review ? 'review-marked' : ''}`}
              disabled={locked}
              aria-pressed={question.marked_for_review}
              onClick={() =>
                engine.edit(question.id, { marked_for_review: !question.marked_for_review })
              }
            >
              <Flag size={17} />
              {question.marked_for_review ? 'Marked for review' : 'Mark for review'}
            </button>
            <button
              className="btn btn-plain"
              disabled={locked || question.selected_option_id == null}
              onClick={() => engine.edit(question.id, { selected_option_id: null })}
            >
              Clear answer
            </button>
          </div>
          <div className="question-navigation">
            <button
              className="btn btn-outline"
              disabled={index === 0}
              onClick={() => move(index - 1)}
            >
              Previous
            </button>
            <button
              className="btn btn-primary"
              disabled={index === attempt.questions.length - 1}
              onClick={() => move(index + 1)}
            >
              Next question
            </button>
          </div>
        </section>
        <aside className="panel navigator">
          <h2>Question navigator</h2>
          <p className="muted text-sm mt-2">Select a number to jump to a question.</p>
          <div className="question-grid" role="group" aria-label="Question navigator">
            {attempt.questions.map((item, position) => (
              <button
                className={`question-number ${item.selected_option_id != null ? 'answered' : ''} ${item.marked_for_review ? 'review' : ''} ${index === position ? 'current' : ''}`}
                key={item.id}
                aria-label={`Question ${position + 1}${item.selected_option_id != null ? ', answered' : ', unanswered'}${item.marked_for_review ? ', marked for review' : ''}`}
                aria-current={index === position ? 'step' : undefined}
                onClick={() => move(position)}
              >
                {position + 1}
              </button>
            ))}
          </div>
          <div className="legend">
            <span>
              <i className="answered" />
              Answered
            </span>
            <span>
              <i className="review" />
              For review
            </span>
            <span>
              <i />
              Unanswered
            </span>
          </div>
          <div className="divider" />
          <p className="muted text-sm">
            {reviewed} marked for review · {attempt.questions.length - answered} unanswered
          </p>
          <button
            className="btn btn-primary w-full mt-5"
            disabled={locked}
            onClick={() => setConfirm(true)}
          >
            {state.submitting ? 'Submitting…' : 'Submit examination'}
          </button>
          <p className="hint mt-3">
            Autosaves every 10 seconds. Keep one tab open for this attempt.
          </p>
        </aside>
      </div>
      <IntegrityPanel
        integrity={integrity}
        active={active && !finalizing && !state.submitting && remaining > 0}
      />
      <Modal
        open={confirm}
        title="Submit your examination?"
        onClose={() => !state.submitting && setConfirm(false)}
      >
        <p>
          You have answered {answered} of {attempt.questions.length} questions.{' '}
          {reviewed > 0 && `${reviewed} are marked for review.`}{' '}
          {attempt.questions.length - answered > 0 && 'Unanswered questions receive zero marks.'}
        </p>
        <p className="mt-3">
          Your pending changes will be saved before submission. You cannot change your answers
          afterwards.
        </p>
        <div className="modal-actions">
          <button
            className="btn btn-outline"
            disabled={state.submitting}
            onClick={() => setConfirm(false)}
          >
            Keep reviewing
          </button>
          <button
            className="btn btn-primary"
            disabled={state.submitting}
            onClick={() => {
              setConfirm(false);
              submitExam().catch(() => {});
            }}
          >
            Save and submit
          </button>
        </div>
      </Modal>
      <Modal
        open={blocker.state === 'blocked'}
        title="Leave this examination?"
        onClose={() => blocker.reset?.()}
      >
        <p>
          Your timer will continue. We will save pending changes before leaving. You can resume this
          attempt from your dashboard.
        </p>
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={() => blocker.reset()}>
            Stay here
          </button>
          <button
            className="btn btn-primary"
            disabled={state.saving || state.submitting}
            onClick={leave}
          >
            Save and leave
          </button>
        </div>
      </Modal>
      <Modal
        open={reloadConfirm}
        title="Reload saved answers?"
        onClose={() => setReloadConfirm(false)}
      >
        <p>
          This discards unsaved choices in this tab and restores the server's saved version. Close
          any other tabs for this attempt before continuing.
        </p>
        <div className="modal-actions">
          <button className="btn btn-outline" onClick={() => setReloadConfirm(false)}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            onClick={() => {
              setReloadConfirm(false);
              engine.reloadSaved();
            }}
          >
            Discard local changes and reload
          </button>
        </div>
      </Modal>
    </div>
  );
}
