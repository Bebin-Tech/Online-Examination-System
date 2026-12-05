import { FormattedText } from '../components/shared/FormattedText';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Clock3,
  MinusCircle,
  Printer,
  RotateCcw,
  XCircle,
  ChevronDown,
} from 'lucide-react';
import { get } from '../api/client';
import { useResource } from '../hooks/useResource';
import {
  Badge,
  Button,
  Card,
  CircularProgress,
  LoadingSkeleton,
  Select,
} from '../components/ui/index.js';
import { DataTable } from '../components/shared/DataTable';
import { EmptyState, ErrorState, FilterBar } from '../components/shared/Patterns';
import { ChartCard } from '../components/shared/ChartCard';
import { PageHeading, PendingNotice, ResourceState } from '../features/student/components';
import { elapsedTime, performanceTrend } from '../features/student/metrics';
import { noAnswersSubmitted } from '../utils/presentation';
import { SubmissionNote } from '../features/student/SubmissionNote';
import { LegacyResultDetails } from './admin/LegacyResultReview';
import { date, number, subjects } from '../utils/format';

export function Results() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = Math.min(10000, Math.max(1, Math.floor(Number(params.get('page')) || 1)));
  const subject = subjects.includes(params.get('subject')) ? params.get('subject') : '';
  const passed = ['true', 'false'].includes(params.get('passed')) ? params.get('passed') : '';
  const resource = useResource(
    (signal) =>
      get(
        '/my-results',
        { page, per_page: 10, ...(subject && { subject }), ...(passed && { passed }) },
        signal,
      ),
    [page, subject, passed],
  );
  function update(key, value) {
    const next = new URLSearchParams(params);
    if (key !== 'page') next.delete('page');
    value ? next.set(key, String(value)) : next.delete(key);
    setParams(next);
  }
  const columns = [
    {
      key: 'exam_title',
      label: 'Exam',
      sortable: true,
      render: (item) => (
        <span className="student-table-title">
          <strong>{item.exam_title}</strong>
          <small>
            Attempt {item.attempt_number}
            {item.status === 'expired' ? ' · Time expired' : ''}
          </small>
          <SubmissionNote item={item} />
        </span>
      ),
    },
    {
      key: 'submitted_at',
      label: 'Submitted',
      sortable: true,
      render: (item) => date(item.submitted_at),
    },
    {
      key: 'score',
      label: 'Marks',
      sortable: true,
      render: (item) => `${number(item.score)} / ${number(item.max_score)}`,
    },
    {
      key: 'percentage',
      label: 'Score',
      sortable: true,
      render: (item) => <strong>{number(item.percentage)}%</strong>,
    },
    {
      key: 'passed',
      label: 'Outcome',
      render: (item) => (
        <Badge tone={item.passed ? 'success' : 'danger'}>
          {item.passed ? 'Passed' : 'Not passed'}
        </Badge>
      ),
    },
  ];
  return (
    <div className="student-page">
      <PageHeading
        eyebrow="EVERY ATTEMPT IS A STEP FORWARD"
        title="Your progress, in perspective."
        description="Review your results. Recognize your strengths. Find your next focus."
        action={
          <Button asChild variant="secondary">
            <Link to="/exams">Explore exams</Link>
          </Button>
        }
      />
      <FilterBar count={resource.data?.pagination.total} onReset={() => setParams({})}>
        <Select label="Subject" value={subject} onChange={(e) => update('subject', e.target.value)}>
          <option value="">All subjects</option>
          {subjects.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
        <Select label="Outcome" value={passed} onChange={(e) => update('passed', e.target.value)}>
          <option value="">All outcomes</option>
          <option value="true">Passed</option>
          <option value="false">Not passed</option>
        </Select>
      </FilterBar>
      <ResourceState resource={resource} label="Loading your results">
        {resource.data && (
          <>
            <PendingNotice
              pending={resource.data.expirations_pending}
              onRefresh={resource.reload}
            />
            <ChartCard
              title="Your performance trend"
              description="Completed attempts on this page, oldest to newest. Filters also apply to this chart."
              data={performanceTrend(resource.data.items)}
              kind="line"
              unit="%"
              series={[{ key: 'value', name: 'Score' }]}
            />
            <div>
              <div className="student-section-heading">
                <h2>Exam history</h2>
                <p>Sorting applies to the current page.</p>
              </div>
              <DataTable
                caption="Completed exam attempts"
                rows={resource.data.items.map((item) => ({
                  ...item,
                  score: Number(item.score),
                  percentage: Number(item.percentage),
                }))}
                columns={columns}
                pagination={{
                  page: resource.data.pagination.page,
                  pageSize: resource.data.pagination.per_page,
                  total: resource.data.pagination.total,
                }}
                onPageChange={(value) => update('page', value)}
                onRowClick={(item) => navigate(`/attempts/${item.id}/result`)}
                preferenceKey="student.results"
                emptyTitle="No results to show"
                emptyDescription="Complete an exam or change your filters to see results."
              />
            </div>
          </>
        )}
      </ResourceState>
    </div>
  );
}
function RetakeAction({ examId }) {
  const resource = useResource((signal) => get(`/exams/${examId}`, undefined, signal), [examId]);
  if (resource.loading)
    return (
      <span className="student-description" role="status">
        Checking retake availability…
      </span>
    );
  if (resource.error)
    return (
      <div className="student-retake-error">
        <p className="student-description">Retake availability could not be checked.</p>
        <Button variant="ghost" size="sm" onClick={resource.reload}>
          Retry availability
        </Button>
      </div>
    );
  const exam = resource.data.exam;
  if (exam.can_resume)
    return (
      <Button asChild variant="secondary">
        <Link to={`/attempts/${exam.active_attempt_id}`}>Resume active attempt</Link>
      </Button>
    );
  return exam.can_start && exam.attempts_remaining > 0 ? (
    <Button asChild variant="secondary">
      <Link to={`/exams/${examId}`}>
        <RotateCcw size={16} />
        Retake exam
      </Link>
    </Button>
  ) : (
    <span className="student-description">
      {exam.attempts_remaining === 0
        ? 'All permitted attempts have been used.'
        : 'Retaking is not currently available.'}
    </span>
  );
}
function ReviewQuestion({ question, index }) {
  return (
    <details className="student-review-card">
      <summary>
        <span className="student-review-number">{index + 1}</span>
        <span className="student-review-prompt">
          <FormattedText>{question.prompt}</FormattedText>
          <small>
            {question.subject} · {question.difficulty} · {number(question.awarded_marks)} marks
          </small>
        </span>
        <Badge
          tone={
            question.state === 'correct'
              ? 'success'
              : question.state === 'wrong'
                ? 'danger'
                : 'neutral'
          }
        >
          {question.state === 'unanswered'
            ? 'Skipped'
            : question.state === 'correct'
              ? 'Correct'
              : 'Wrong'}
        </Badge>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="student-review-body">
        <ul>
          {question.options.map((option) => (
            <li
              key={option.id}
              className={
                option.id === question.correct_option_id
                  ? 'is-correct'
                  : option.id === question.selected_option_id
                    ? 'is-wrong'
                    : ''
              }
            >
              <span>
                <FormattedText>{option.text}</FormattedText>
              </span>
              <span className="student-option-labels">
                {option.id === question.correct_option_id && (
                  <span>
                    <CheckCircle2 size={15} />
                    Correct answer
                  </span>
                )}
                {option.id === question.selected_option_id && <span>Your answer</span>}
              </span>
            </li>
          ))}
        </ul>
        {question.selected_option_id == null && (
          <p className="student-description student-spaced">You left this question unanswered.</p>
        )}
        <div className="student-explanation">
          <strong>Why this answer?</strong>
          <p>
            <FormattedText>
              {question.explanation || 'No explanation was provided for this question.'}
            </FormattedText>
          </p>
        </div>
      </div>
    </details>
  );
}
function StudentResultDetails() {
  useEffect(() => {
    let expanded = [];
    const before = () => {
      expanded = [...document.querySelectorAll('.student-review-card')].filter(
        (node) => !node.open,
      );
      expanded.forEach((node) => {
        node.open = true;
      });
    };
    const after = () => {
      expanded.forEach((node) => {
        node.open = false;
      });
      expanded = [];
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      after();
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, []);

  const { id } = useParams();
  const [filter, setFilter] = useState('all');
  const resource = useResource((signal) => get(`/attempts/${id}/result`, undefined, signal), [id]);
  const result = resource.data;
  if (resource.loading)
    return (
      <div className="student-page">
        <LoadingSkeleton label="Loading your server-verified result" rows={6} />
      </div>
    );
  if (resource.error)
    return (
      <div className="student-page">
        <PageHeading title="Exam result" eyebrow="YOUR RESULTS" />
        {resource.error.status === 409 ? (
          <Card>
            <EmptyState
              title="Your exam is still in progress"
              description="Submit your attempt to receive a server-graded result."
              action={
                <Button asChild>
                  <Link to={`/attempts/${id}`}>Resume exam</Link>
                </Button>
              }
            />
          </Card>
        ) : (
          <ErrorState error={resource.error} onRetry={resource.reload} />
        )}
      </div>
    );
  const review = result.review.filter((question) => filter === 'all' || question.state === filter);
  return (
    <div className="student-page student-result-page">
      <Link to="/results" className="portal-text-link student-no-print">
        All results
      </Link>
      <PageHeading
        eyebrow={`ATTEMPT ${result.attempt_number} · ${date(result.submitted_at)}`}
        title={result.exam.title}
        description="Take a moment to reflect on what you’ve learned."
        action={
          <Button variant="secondary" className="student-no-print" onClick={() => window.print()}>
            <Printer size={17} />
            Print / save PDF
          </Button>
        }
      />
      {noAnswersSubmitted(result) && (
        <div role="status" className="student-notice">
          <MinusCircle size={18} />
          <p>
            <strong>No answers submitted.</strong> This attempt is included in your score history.
            Your selected review filter shows which questions were skipped.
          </p>
        </div>
      )}
      <Card className={`student-result-hero ${result.passed ? 'is-passed' : ''}`}>
        <CircularProgress value={Number(result.percentage)} size={152} label="Final score" />
        <div>
          <Badge tone={result.passed ? 'success' : 'danger'}>
            {result.passed ? 'Passed' : 'Not passed'}
          </Badge>
          <h2>
            {result.passed
              ? 'A step worth recognizing.'
              : 'Every attempt offers a new perspective.'}
          </h2>
          <p>
            <strong>{number(result.percentage)}%</strong> · {number(result.score)} of{' '}
            {number(result.max_score)} marks · Pass mark {number(result.exam.pass_percentage)}%
          </p>
          <span className="student-description">
            {result.status === 'expired'
              ? 'Finalized after the time limit.'
              : 'Exam submitted and graded.'}
          </span>
        </div>
      </Card>
      <div className="student-result-counts">
        {[
          [CheckCircle2, 'Correct', result.correct, 'success'],
          [XCircle, 'Wrong', result.wrong, 'danger'],
          [MinusCircle, 'Skipped', result.unanswered, 'neutral'],
          [Clock3, 'Time taken', elapsedTime(result), 'primary'],
        ].map(([Icon, label, value, tone]) => (
          <Card key={label}>
            <span className={`ui-tone-${tone}`}>
              <Icon size={20} />
            </span>
            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          </Card>
        ))}
      </div>
      <p className="student-description">
        Time taken is the elapsed interval up to submission or the deadline, whichever came first.
        It includes time away from the page.
      </p>
      {Number(result.raw_score) < 0 && (
        <p className="ui-callout ui-tone-warning">
          Negative marking produced a raw score of {number(result.raw_score)}. Your final score is
          floored at zero.
        </p>
      )}
      <ChartCard
        title="Subject-wise performance"
        description="Subject percentages are floored at zero. Marks in the answer review retain negative deductions."
        kind="bar"
        data={result.subjects.map((item) => ({ ...item, value: Number(item.percentage) }))}
        xKey="subject"
        unit="%"
        series={[{ key: 'value', name: 'Score' }]}
      />
      <section>
        <div className="student-section-heading">
          <div>
            <h2>Look a little closer.</h2>
            <p>
              Review your answer alongside the correct one. Printing includes the current review
              filter.
            </p>
          </div>
          <fieldset className="student-review-filters student-no-print">
            <legend className="sr-only">Filter answer review</legend>
            {[
              ['all', 'All'],
              ['wrong', 'Wrong'],
              ['unanswered', 'Skipped'],
              ['correct', 'Correct'],
            ].map(([value, label]) => (
              <Button
                key={value}
                variant={filter === value ? 'secondary' : 'ghost'}
                size="sm"
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </Button>
            ))}
          </fieldset>
        </div>
        <p className="student-description student-review-count" aria-live="polite">
          {review.length} of {result.review.length} questions shown
        </p>
        {review.length ? (
          review.map((question) => (
            <ReviewQuestion
              question={question}
              index={result.review.indexOf(question)}
              key={question.question_id}
            />
          ))
        ) : (
          <Card>
            <EmptyState
              title="No answers in this category"
              description="Choose another filter to continue your review."
            />
          </Card>
        )}
      </section>
      <Card className="student-retake student-no-print">
        <div>
          <h3>Ready for your next step?</h3>
          <p className="student-description">Revisit the concepts, then check what’s available.</p>
        </div>
        <RetakeAction examId={result.exam.id} />
      </Card>
    </div>
  );
}
export function ResultDetails({ admin = false }) {
  return admin ? <LegacyResultDetails admin /> : <StudentResultDetails />;
}
