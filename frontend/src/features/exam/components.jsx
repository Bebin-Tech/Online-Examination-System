import { AlertCircle, CheckCircle2, CloudUpload, Flag, ShieldCheck, WifiOff } from 'lucide-react';
import { Badge, Button } from '../../components/ui/index.js';

export function SaveIndicator({ state, online }) {
  const message = state.conflict
    ? 'Save conflict — review required'
    : state.submitting
      ? 'Submitting your examination…'
      : state.saving
        ? 'Saving answers…'
        : state.saveError
          ? 'Save / connection needs attention'
          : state.dirtyCount
            ? `${state.dirtyCount} unsaved change${state.dirtyCount === 1 ? '' : 's'}`
            : 'Saved';
  const pending = state.dirtyCount > 0 || !!state.saveError || state.conflict;
  const Icon = !online
    ? WifiOff
    : pending
      ? AlertCircle
      : state.saving || state.submitting
        ? CloudUpload
        : CheckCircle2;
  return (
    <span className={`exam-save-indicator ${pending ? 'is-pending' : 'is-saved'}`} role="status">
      <Icon size={16} aria-hidden="true" />
      {message}
    </span>
  );
}
export function ExamNotice({ title, children, action, tone = 'warning' }) {
  return (
    <div className={`exam-notice ui-tone-${tone}`} role={tone === 'danger' ? 'alert' : 'status'}>
      <AlertCircle size={20} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        <div>{children}</div>
      </div>
      {action}
    </div>
  );
}
export function SubmissionSummary({ total, answered, reviewed, dirty }) {
  return (
    <div className="exam-submit-summary">
      <dl>
        <div>
          <dt>Answered</dt>
          <dd>{answered}</dd>
        </div>
        <div>
          <dt>Unanswered</dt>
          <dd>{total - answered}</dd>
        </div>
        <div>
          <dt>
            <Flag size={14} /> For review
          </dt>
          <dd>{reviewed}</dd>
        </div>
      </dl>
      <p>
        {dirty
          ? `${dirty} pending change${dirty === 1 ? '' : 's'} will be saved before submission.`
          : 'Your answers are saved.'}{' '}
        Unanswered questions receive zero marks. Marked questions are graded using their selected
        answer.
      </p>
    </div>
  );
}
export function ActivityStatus({ integrity, active }) {
  return (
    <section className="exam-activity" aria-label="Examination activity">
      <div className="exam-activity-heading">
        <ShieldCheck size={18} />
        <strong>A focused examination</strong>
        <Badge tone="neutral">
          {integrity.loaded
            ? `${integrity.warningCount} warning${integrity.warningCount === 1 ? '' : 's'}`
            : 'Loading activity'}
        </Badge>
      </div>
      <p>
        Tab changes and fullscreen exits are recorded for review. They do not automatically affect
        your grade.
      </p>
      {active && integrity.supported && !integrity.fullscreen && (
        <Button variant="secondary" size="sm" onClick={integrity.enterFullscreen}>
          Enter fullscreen
        </Button>
      )}
      {!integrity.supported && (
        <p>Fullscreen is unavailable in this browser. You can continue answering.</p>
      )}
      {integrity.fullscreen && <p className="exam-activity-success">Fullscreen is active.</p>}
      {integrity.fullscreenError && <p role="status">{integrity.fullscreenError}</p>}
      {integrity.lastWarning &&
        !['tab_hidden', 'fullscreen_exit'].includes(integrity.lastEventType) && (
          <p role="status" className="exam-activity-warning">
            {integrity.lastWarning}
          </p>
        )}
      {integrity.error && (
        <div className="exam-activity-warning" role="status">
          <p>
            Activity sync needs attention.{' '}
            {integrity.stopped
              ? 'The server is no longer accepting these events.'
              : 'Pending events will retry.'}{' '}
            Answers use their own save status.
          </p>
          {!integrity.stopped && (
            <Button
              variant="ghost"
              size="sm"
              loading={integrity.syncing}
              onClick={() =>
                integrity.queue
                  .load()
                  .then(() => integrity.queue.flush())
                  .catch(() => {})
              }
            >
              Retry activity sync
            </Button>
          )}
        </div>
      )}
      {(integrity.storageError || integrity.full) && (
        <p role="status" className="exam-activity-warning">
          {integrity.full
            ? 'Some activity could not be queued.'
            : 'Activity could not be saved for refresh recovery.'}{' '}
          Answering remains available.
        </p>
      )}
      <p className="exam-activity-meta">
        {integrity.pending} pending activity events · Copy, paste and right-click are disabled while
        answering.
      </p>
    </section>
  );
}
