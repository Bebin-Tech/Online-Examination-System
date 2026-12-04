import { FormattedText } from '../components/shared/FormattedText';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useBlocker, useNavigate, useParams } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Flag,
  Grid2X2,
  PanelRightClose,
  PanelRightOpen,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { useAttempt } from '../hooks/useAttempt';
import { useIntegrity } from '../hooks/useIntegrity';
import { useSession } from '../store/session';
import { useToasts } from '../store/toasts';
import {
  Badge,
  Button,
  Card,
  Dialog,
  Drawer,
  LoadingSkeleton,
  ProgressBar,
  RadioCard,
} from '../components/ui/index.js';
import { ErrorState } from '../components/shared/Patterns';
import { CountdownTimer, QuestionNavigator } from '../components/shared/ExamControls';
import {
  ActivityStatus,
  ExamNotice,
  SaveIndicator,
  SubmissionSummary,
} from '../features/exam/components';
import { number } from '../utils/format';

export function ExamRoom() {
  const { id } = useParams();
  const [state, engine] = useAttempt(id);
  const [index, setIndex] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const [reloadConfirm, setReloadConfirm] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [warning, setWarning] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [leaveError, setLeaveError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const scope = useRef(null);
  const heading = useRef(null);
  const autoStarted = useRef(false);
  const manualSubmission = useRef(null);
  const allowNavigation = useRef(false);
  const seenWarning = useRef(0);
  const restored = useRef(null);
  const previousQuestion = useRef(null);
  const drawerSelected = useRef(false);
  const navigate = useNavigate();
  const userId = useSession((store) => store.session?.user.id) || 0;
  const { attempt, remaining } = state;
  const active = attempt?.status === 'in_progress' && !state.result;
  const locked = !active || remaining <= 0 || state.submitting || state.conflict || finalizing;
  const questionIndex = Math.max(0, Math.min(index, (attempt?.questions.length || 1) - 1));
  const question = attempt?.questions[questionIndex];
  const integrity = useIntegrity(
    id,
    !!active && remaining > 0 && !state.submitting && !finalizing,
    scope,
  );
  const blocker = useBlocker(() => active && !allowNavigation.current);
  const submitExam = useCallback(
    async (automatic = false) => {
      setFinalizing(true);
      setSubmitError('');
      try {
        // Activity is best effort; a slow logging request must never hold up deadline grading.
        integrity.queue.flush().catch(() => {});
        // Let an earlier manual operation settle first. If its save fails at the
        // deadline, the automatic path must still reach server finalization.
        if (automatic && manualSubmission.current) {
          await manualSubmission.current.catch(() => {});
          setSubmitError('');
        }
        const operation = engine.submit(automatic || engine.getSnapshot().remaining <= 0);
        if (!automatic) manualSubmission.current = operation;
        try {
          return await operation;
        } finally {
          if (manualSubmission.current === operation) manualSubmission.current = null;
        }
      } catch (error) {
        setSubmitError(error.message || 'Submission could not be confirmed. Please retry.');
        throw error;
      } finally {
        setFinalizing(false);
      }
    },
    [engine, integrity.queue],
  );
  useEffect(() => {
    autoStarted.current = false;
    allowNavigation.current = false;
    restored.current = null;
    previousQuestion.current = null;
    seenWarning.current = 0;
    setIndex(0);
    setConfirm(false);
    setNavigatorOpen(false);
    setWarning('');
    setReloadConfirm(false);
    setSubmitError('');
  }, [id]);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  useEffect(() => {
    function unload(event) {
      if (engine.getSnapshot().dirtyCount) {
        event.preventDefault();
        event.returnValue = '';
      }
    }
    window.addEventListener('beforeunload', unload);
    return () => window.removeEventListener('beforeunload', unload);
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
      setReloadConfirm(false);
      setNavigatorOpen(false);
      setWarning('');
      submitExam(true).catch(() => {});
    }
  }, [active, remaining, submitExam]);
  useEffect(() => {
    const sequence = integrity.warningSequence || 0;
    if (sequence > seenWarning.current) {
      seenWarning.current = sequence;
      if (['tab_hidden', 'fullscreen_exit'].includes(integrity.lastEventType))
        setWarning(integrity.lastWarning);
    }
  }, [integrity.warningSequence, integrity.lastEventType, integrity.lastWarning]);
  useEffect(() => {
    if (attempt && restored.current !== attempt.id) {
      restored.current = attempt.id;
      try {
        const saved = Number(sessionStorage.getItem(`commerce.question.v1:${userId}:${id}`));
        const position = attempt.questions.findIndex((item) => item.id === saved);
        setIndex(position >= 0 ? position : 0);
      } catch {
        /* A storage restriction must not interrupt answering. */
      }
    }
  }, [attempt, id, userId]);
  useEffect(() => {
    if (question && previousQuestion.current !== question.id) {
      if (previousQuestion.current !== null) {
        heading.current?.focus({ preventScroll: true });
        heading.current?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      }
      previousQuestion.current = question.id;
    }
  }, [question]);
  const dialogOpen =
    confirm || reloadConfirm || navigatorOpen || !!warning || blocker.state === 'blocked';
  useEffect(() => {
    function shortcuts(event) {
      if (
        locked ||
        dialogOpen ||
        !question ||
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey
      )
        return;
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          'input:not([type="radio"]),textarea,select,[contenteditable]:not([contenteditable="false"]),[role="dialog"],[role="alertdialog"]',
        ) ||
        document.querySelector('[role="dialog"],[role="alertdialog"]')
      )
        return;
      const key = event.key.toLowerCase();
      const optionIndex = /^[1-4]$/.test(key)
        ? Number(key) - 1
        : /^[a-d]$/.test(key)
          ? key.charCodeAt(0) - 97
          : -1;
      const option = question.options[optionIndex];
      if (!option) return;
      event.preventDefault();
      if (question.selected_option_id !== option.id)
        engine.edit(question.id, { selected_option_id: option.id });
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [locked, dialogOpen, question, engine]);
  function move(next, fromDrawer = false) {
    const position = Math.max(0, Math.min(next, attempt.questions.length - 1));
    setIndex(position);
    try {
      sessionStorage.setItem(
        `commerce.question.v1:${userId}:${id}`,
        String(attempt.questions[position].id),
      );
    } catch {
      /* Continue with in-memory navigation. */
    }
    if (fromDrawer) {
      drawerSelected.current = true;
      setNavigatorOpen(false);
    }
    if (state.dirtyCount && !locked) engine.flush().catch(() => {});
  }
  async function leave() {
    setLeaving(true);
    setLeaveError('');
    try {
      await engine.flush();
      integrity.queue.flush().catch(() => {});
      allowNavigation.current = true;
      blocker.proceed();
    } catch (error) {
      setLeaveError(error.message || 'Save could not be confirmed. Keep this tab open and retry.');
    } finally {
      setLeaving(false);
    }
  }
  async function retryConnection() {
    try {
      if (remaining <= 0) await submitExam(true);
      else {
        await engine.flush();
        await engine.refresh();
      }
    } catch {
      /* The coordinator retains the failed payload and presents the save error. */
    }
  }
  if (state.loading)
    return (
      <div className="exam-loading">
        <p className="portal-eyebrow">YOUR EXAMINATION WORKSPACE</p>
        <h1>Restoring your examination.</h1>
        <p>Loading the server’s saved answers and remaining time.</p>
        <Card>
          <LoadingSkeleton label="Restoring your saved examination" rows={5} />
        </Card>
      </div>
    );
  if (state.error)
    return (
      <div className="exam-loading">
        <h1>Let’s reconnect.</h1>
        <ErrorState error={state.error} onRetry={() => engine.load()} />
      </div>
    );
  if (!attempt || !question)
    return (
      <div className="exam-loading">
        <ErrorState
          title="The examination could not be displayed"
          error={{
            message: 'No questions were returned. Reload to check the server’s attempt state.',
          }}
          onRetry={() => engine.load()}
        />
      </div>
    );
  const answered = attempt.questions.filter((item) => item.selected_option_id != null).length;
  const reviewed = attempt.questions.filter((item) => item.marked_for_review).length;
  const submitting = state.submitting || finalizing;
  const navigateQuestions = (
    <QuestionNavigator
      questions={attempt.questions}
      currentIndex={questionIndex}
      onSelect={(position) => move(position)}
      disabled={submitting}
    />
  );
  return (
    <div className="exam-room" ref={scope}>
      <header className="exam-sticky-header">
        <div className="exam-header-inner">
          <div className="exam-header-title">
            <span className="portal-eyebrow">
              <ShieldCheck size={14} /> EXAMINATION IN PROGRESS · ATTEMPT {attempt.attempt_number}
            </span>
            <h1>{attempt.exam.title}</h1>
          </div>
          <CountdownTimer remainingMs={remaining} />
          <Button
            className="exam-header-submit"
            onClick={() => setConfirm(true)}
            disabled={locked || !online}
            loading={submitting}
          >
            Submit exam
          </Button>
          <div className="exam-header-progress">
            <ProgressBar
              value={answered}
              max={attempt.questions.length}
              label="Questions answered"
            />
            <span>
              {answered} / {attempt.questions.length} answered
            </span>
          </div>
        </div>
      </header>
      <div className={`exam-body ${collapsed ? 'is-collapsed' : ''}`}>
        <div className="exam-status-row">
          <SaveIndicator state={state} online={online} />
          <span className="exam-autosave-note">Autosaves every 10 seconds</span>
          {state.dirtyCount > 0 && remaining > 0 && (
            <Button
              variant="ghost"
              size="sm"
              disabled={state.saving || submitting || state.conflict || !online}
              onClick={() => engine.flush().catch(() => {})}
            >
              Save now
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            className="exam-mobile-questions"
            aria-expanded={navigatorOpen}
            onClick={() => setNavigatorOpen(true)}
          >
            <Grid2X2 size={16} />
            Questions
          </Button>
          {collapsed && (
            <Button
              variant="ghost"
              size="sm"
              className="exam-desktop-nav-toggle"
              onClick={() => setCollapsed(false)}
            >
              <PanelRightOpen size={17} />
              Show navigator
            </Button>
          )}
        </div>
        <div className="exam-notices">
          {!online && (
            <ExamNotice title="You’re offline">
              <span>
                Keep this tab open. Unsaved changes stay in this tab until the server receives them.
                Your timer continues.
              </span>
            </ExamNotice>
          )}
          {remaining <= 0 && (
            <ExamNotice
              title="Time is up. Answering is closed."
              tone="warning"
              action={
                !submitting && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => submitExam(true).catch(() => {})}
                  >
                    Retry submission
                  </Button>
                )
              }
            >
              {submitting
                ? 'Submitting your saved answers…'
                : 'If submission has not completed, reconnect and retry. Your original deadline remains in effect.'}
            </ExamNotice>
          )}
          {state.saveError && (
            <ExamNotice
              title={
                state.conflict
                  ? 'Another tab changed this attempt.'
                  : 'Save or submission could not be confirmed.'
              }
              tone="danger"
              action={
                state.conflict && remaining > 0 ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={submitting}
                    onClick={() => setReloadConfirm(true)}
                  >
                    Reload saved answers
                  </Button>
                ) : (
                  remaining > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={state.saving || submitting}
                      onClick={retryConnection}
                    >
                      Retry save / connection
                    </Button>
                  )
                )
              }
            >
              <p>
                {state.saveError.message}
                {state.saveError.retryAfter > 0 &&
                  ` Wait ${state.saveError.retryAfter} seconds before retrying.`}
              </p>
              {state.dirtyCount > 0 && (
                <p>Your unsaved changes remain in this tab. Keep it open.</p>
              )}
            </ExamNotice>
          )}
          {!state.saveError && submitError && !submitting && (
            <ExamNotice title="Submission needs attention" tone="danger">
              {submitError}
            </ExamNotice>
          )}
        </div>
        <section className="exam-question-column" aria-labelledby="question-title">
          <Card className="exam-question-card">
            <div className="exam-question-meta">
              <span>
                QUESTION {questionIndex + 1} OF {attempt.questions.length}
              </span>
              <Badge tone="primary">{question.subject}</Badge>
              <Badge tone="neutral">{question.difficulty}</Badge>
            </div>
            <h2 id="question-title" className="exam-question-prompt" tabIndex={-1} ref={heading}>
              <FormattedText>{question.prompt}</FormattedText>
            </h2>
            <p className="exam-marking">
              {number(question.marks)} marks ·{' '}
              {Number(question.negative_marks)
                ? `${number(question.negative_marks)} deducted for a wrong answer`
                : 'No negative marking'}
            </p>
            <fieldset disabled={locked} className="exam-answer-fieldset">
              <legend className="sr-only">
                Choose one answer for question {questionIndex + 1}
              </legend>
              {question.options.map((option, position) => (
                <RadioCard
                  key={option.id}
                  name={`question-${question.id}`}
                  label={<FormattedText>{option.text}</FormattedText>}
                  letter={String.fromCharCode(65 + position)}
                  value={option.id}
                  checked={question.selected_option_id === option.id}
                  onChange={() => engine.edit(question.id, { selected_option_id: option.id })}
                />
              ))}
            </fieldset>
            <p className="exam-shortcut-hint">
              Keyboard: 1–4 or A–D to choose an answer. Arrow keys move between options.
            </p>
            <div className="exam-question-tools">
              <Button
                variant={question.marked_for_review ? 'secondary' : 'ghost'}
                disabled={locked}
                aria-pressed={!!question.marked_for_review}
                className={question.marked_for_review ? 'exam-marked' : ''}
                onClick={() =>
                  engine.edit(question.id, { marked_for_review: !question.marked_for_review })
                }
              >
                <Flag size={17} />
                {question.marked_for_review ? 'Marked for review' : 'Mark for review'}
              </Button>
              <Button
                variant="ghost"
                disabled={locked || question.selected_option_id == null}
                onClick={() => engine.edit(question.id, { selected_option_id: null })}
              >
                Clear answer
              </Button>
            </div>
          </Card>
          <div className="exam-question-pagination">
            <Button
              variant="secondary"
              disabled={questionIndex === 0 || submitting}
              onClick={() => move(questionIndex - 1)}
            >
              <ChevronLeft size={18} />
              Previous
            </Button>
            <span>
              {questionIndex + 1} of {attempt.questions.length}
            </span>
            <Button
              disabled={questionIndex === attempt.questions.length - 1 || submitting}
              onClick={() => move(questionIndex + 1)}
            >
              Next
              <ChevronRight size={18} />
            </Button>
          </div>
          <div className="exam-mobile-activity">
            <ActivityStatus integrity={integrity} active={active && !submitting && remaining > 0} />
          </div>
        </section>
        {!collapsed && (
          <aside className="exam-navigation-column">
            <Card>
              <div className="exam-nav-heading">
                <span className="portal-eyebrow">YOUR EXAMINATION</span>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Hide navigator"
                  onClick={() => setCollapsed(true)}
                >
                  <PanelRightClose size={18} />
                </Button>
              </div>
              {navigateQuestions}
              <div className="exam-nav-summary">
                <span>{reviewed} marked for review</span>
                <span>{attempt.questions.length - answered} unanswered</span>
              </div>
              <Button
                className="exam-wide"
                disabled={locked || !online}
                loading={submitting}
                onClick={() => setConfirm(true)}
              >
                Submit examination
              </Button>
              <p className="exam-sidebar-note">
                Your selected answers on marked questions are included when you submit.
              </p>
            </Card>
            <ActivityStatus integrity={integrity} active={active && !submitting && remaining > 0} />
          </aside>
        )}
      </div>
      <Drawer
        open={navigatorOpen}
        onOpenChange={setNavigatorOpen}
        className="exam-dialog exam-navigator-drawer"
        title="Your questions"
        description="Jump to a question. Marked questions keep their selected answer."
        onCloseAutoFocus={(event) => {
          if (drawerSelected.current) {
            event.preventDefault();
            drawerSelected.current = false;
            heading.current?.focus({ preventScroll: true });
          }
        }}
      >
        <QuestionNavigator
          questions={attempt.questions}
          currentIndex={questionIndex}
          onSelect={(position) => move(position, true)}
          disabled={submitting}
        />
        <div className="exam-nav-summary">
          <span>{reviewed} marked for review</span>
          <span>{attempt.questions.length - answered} unanswered</span>
        </div>
      </Drawer>
      <Dialog
        open={confirm}
        onOpenChange={(open) => {
          if (!submitting) setConfirm(open);
        }}
        className="exam-dialog"
        title="Submit your examination?"
        description="You cannot change your answers after submission."
        footer={
          <>
            <Button variant="secondary" disabled={submitting} onClick={() => setConfirm(false)}>
              Keep reviewing
            </Button>
            <Button loading={submitting} onClick={() => submitExam().catch(() => {})}>
              Save and submit
            </Button>
          </>
        }
      >
        <SubmissionSummary
          total={attempt.questions.length}
          answered={answered}
          reviewed={reviewed}
          dirty={state.dirtyCount}
        />
        {submitError && (
          <p className="ui-callout ui-tone-danger" role="alert">
            {submitError}
          </p>
        )}
      </Dialog>
      <Dialog
        open={!!warning && active && remaining > 0}
        onOpenChange={(open) => {
          if (!open) setWarning('');
        }}
        className="exam-dialog"
        title="Keep your focus here."
        description="This activity is recorded for instructor review; it does not automatically change your grade."
        footer={<Button onClick={() => setWarning('')}>Continue examination</Button>}
      >
        <p className="exam-dialog-copy">{warning}</p>
        <p className="exam-dialog-copy">
          Recorded focus warnings: {integrity.loaded ? integrity.warningCount : 'syncing'}. Your
          examination timer continues while this message is open.
        </p>
      </Dialog>
      <Dialog
        open={blocker.state === 'blocked'}
        onOpenChange={(open) => {
          if (!open && !leaving) blocker.reset?.();
        }}
        className="exam-dialog"
        title="Leave this examination?"
        description="Your timer will continue. Pending answers must save before you leave."
        footer={
          <>
            <Button variant="secondary" disabled={leaving} onClick={() => blocker.reset()}>
              Stay here
            </Button>
            <Button loading={leaving} disabled={submitting} onClick={leave}>
              Save and leave
            </Button>
          </>
        }
      >
        <p className="exam-dialog-copy">
          You can resume the same attempt from your dashboard. Keep this tab open if a save cannot
          be confirmed.
        </p>
        {leaveError && (
          <p className="ui-callout ui-tone-danger" role="alert">
            {leaveError}
          </p>
        )}
      </Dialog>
      <Dialog
        open={reloadConfirm}
        onOpenChange={setReloadConfirm}
        className="exam-dialog"
        title="Reload the server’s saved answers?"
        description="This discards unsaved choices in this tab. Close any other tabs for this attempt first."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReloadConfirm(false)}>
              Keep local changes
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setReloadConfirm(false);
                engine.reloadSaved();
              }}
            >
              <RotateCcw size={16} />
              Discard local changes and reload
            </Button>
          </>
        }
      >
        <p className="exam-dialog-copy">
          Only the answers already received by the server will be restored. Your original deadline
          stays in effect.
        </p>
      </Dialog>
    </div>
  );
}
