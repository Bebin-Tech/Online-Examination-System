import { useEffect, useRef } from 'react';
import { Check, Clock3, Flag } from 'lucide-react';
import { cn } from '../../lib/utils';

export function CountdownTimer({ remainingMs, onExpire, compact = false }) {
  const expired = useRef(false);
  const ready = typeof remainingMs === 'number' && Number.isFinite(remainingMs);
  const seconds = ready ? Math.max(0, Math.ceil(remainingMs / 1000)) : null;
  useEffect(() => {
    if (!ready) return;
    if (remainingMs > 0) expired.current = false;
    else if (!expired.current) {
      expired.current = true;
      onExpire?.();
    }
  }, [remainingMs, onExpire, ready]);
  const tone =
    seconds !== null && seconds <= 60
      ? 'danger'
      : seconds !== null && seconds <= 300
        ? 'warning'
        : 'neutral';
  const formatted =
    seconds === null
      ? '—:—'
      : `${Math.floor(seconds / 60)
          .toString()
          .padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  const status =
    tone === 'danger'
      ? 'One minute or less remaining'
      : tone === 'warning'
        ? 'Five minutes or less remaining'
        : 'Time remaining';
  return (
    <div className={cn('ui-countdown', `ui-tone-${tone}`, compact && 'ui-countdown-compact')}>
      <Clock3 size={20} aria-hidden="true" />
      <div>
        <span>Time remaining</span>
        <strong role="timer" aria-label="Time remaining" aria-live="off">
          {formatted}
        </strong>
      </div>
      <span className="sr-only" role="status">
        {seconds === 0 ? 'Time is up. Answering is closed.' : status}
      </span>
    </div>
  );
}
export function QuestionNavigator({ questions, currentIndex, onSelect, disabled = false }) {
  const answered = questions.filter(
    (question) => question.answered ?? question.selected_option_id != null,
  ).length;
  return (
    <section className="ui-question-nav" aria-label="Question navigator">
      <div className="ui-section-heading">
        <h3>Questions</h3>
        <span>
          {answered}/{questions.length} answered
        </span>
      </div>
      <div className="ui-question-grid">
        {questions.map((question, index) => {
          const isAnswered = question.answered ?? question.selected_option_id != null;
          const marked = question.marked_for_review || question.marked;
          return (
            <button
              type="button"
              key={question.id}
              disabled={disabled}
              onClick={() => onSelect(index)}
              aria-label={`Question ${index + 1}, ${isAnswered ? 'answered' : 'unanswered'}${marked ? ', marked for review' : ''}`}
              aria-current={index === currentIndex ? 'step' : undefined}
              className={cn(
                'ui-question-number',
                isAnswered && 'is-answered',
                marked && 'is-marked',
              )}
            >
              {index + 1}
              {marked ? (
                <Flag size={10} aria-hidden="true" />
              ) : isAnswered ? (
                <Check size={10} aria-hidden="true" />
              ) : null}
            </button>
          );
        })}
      </div>
      <ul className="ui-nav-key">
        <li>
          <Check size={13} />
          Answered
        </li>
        <li>
          <Flag size={13} />
          Marked for review
        </li>
        <li>
          <span className="ui-key-empty" />
          Unanswered
        </li>
      </ul>
    </section>
  );
}
