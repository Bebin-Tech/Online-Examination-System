import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { get } from '../api/client';
import { useResource } from '../hooks/useResource';
import {
  Alert,
  Badge,
  Empty,
  Failure,
  Loading,
  PageTitle,
  Pagination,
  Select,
} from '../components/UI';
import { PerformanceChart } from '../components/Charts';
import { date, number, subjects } from '../utils/format';

export function Results() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const subject = params.get('subject') || '';
  const passed = params.get('passed') || '';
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
    next.delete('page');
    value ? next.set(key, value) : next.delete(key);
    setParams(next);
  }
  return (
    <>
      <PageTitle eyebrow="EVERY ATTEMPT IS A STEP FORWARD" title="My results">
        Review your completed examinations and learn from each answer.
      </PageTitle>
      <div className="filter-row">
        <Select
          label="Subject"
          value={subject}
          onChange={(event) => update('subject', event.target.value)}
        >
          <option value="">All subjects</option>
          {subjects.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
        <Select
          label="Outcome"
          value={passed}
          onChange={(event) => update('passed', event.target.value)}
        >
          <option value="">All outcomes</option>
          <option value="true">Passed</option>
          <option value="false">Not passed</option>
        </Select>
      </div>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <Failure error={resource.error} retry={resource.reload} />
      ) : (
        <>
          {resource.data.expirations_pending && (
            <Alert
              tone="info"
              action={
                <button className="text-link" onClick={resource.reload}>
                  Refresh results
                </button>
              }
            >
              Some expired attempts are still being finalized.
            </Alert>
          )}
          {resource.data.items.length ? (
            <div className="panel table-wrap">
              <table className="data-table">
                <caption className="sr-only">Completed examination attempts</caption>
                <thead>
                  <tr>
                    <th>Examination</th>
                    <th>Submitted</th>
                    <th>Score</th>
                    <th>Percentage</th>
                    <th>Outcome</th>
                    <th>
                      <span className="sr-only">Review</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {resource.data.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.exam_title}</strong>
                        <span className="block muted text-sm">
                          Attempt {item.attempt_number}
                          {item.status === 'expired' && ' · Time expired'}
                        </span>
                      </td>
                      <td>{date(item.submitted_at)}</td>
                      <td>
                        {number(item.score)} / {number(item.max_score)}
                      </td>
                      <td>{number(item.percentage)}%</td>
                      <td>
                        <Badge tone={item.passed ? 'teal' : 'amber'}>
                          {item.passed ? 'Passed' : 'Not passed'}
                        </Badge>
                      </td>
                      <td>
                        <Link
                          className="text-link"
                          to={`/attempts/${item.id}/result`}
                          aria-label={`Review ${item.exam_title}, attempt ${item.attempt_number}`}
                        >
                          Review
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title="No results to show">
              Complete an examination or change your filters to see results.
            </Empty>
          )}
          <Pagination
            value={resource.data.pagination}
            onChange={(value) => update('page', value)}
          />
        </>
      )}
    </>
  );
}
export function ResultDetails({ admin = false }) {
  const { id } = useParams();
  const [filter, setFilter] = useState('all');
  const resource = useResource(
    (signal) => get(admin ? `/admin/results/${id}` : `/attempts/${id}/result`, undefined, signal),
    [id, admin],
  );
  if (resource.loading) return <Loading text="Loading your server-verified result…" />;
  if (resource.error)
    return (
      <>
        <PageTitle title="Examination result" />
        {resource.error.status === 409 ? (
          <Alert tone="info">
            This attempt has not been submitted.{' '}
            {!admin && (
              <Link className="text-link" to={`/attempts/${id}`}>
                Resume your examination
              </Link>
            )}
          </Alert>
        ) : (
          <Failure error={resource.error} retry={resource.reload} />
        )}
      </>
    );
  const result = resource.data;
  const review = result.review.filter((question) => filter === 'all' || question.state === filter);
  return (
    <>
      <Link className="text-link" to={admin ? '/admin/results' : '/results'}>
        All results
      </Link>
      {admin && (
        <Alert tone="info">
          Student: {result.student.name} · {result.student.email} · #{result.student.id}
        </Alert>
      )}
      {admin && (
        <section className="panel mb-6" aria-label="Recorded examination activity">
          <h2>Recorded examination activity</h2>
          <p className="muted text-sm mt-2">
            Browser-reported signals are context for review. They do not prove misconduct and do not
            change grading automatically.
          </p>
          {result.integrity_events?.length ? (
            <ul className="activity-counts">
              {result.integrity_events.map((event) => (
                <li key={event.event_type}>
                  <span>
                    {{
                      tab_hidden: 'Tab left / hidden',
                      fullscreen_exit: 'Fullscreen exited',
                      copy_blocked: 'Copy or cut blocked',
                      paste_blocked: 'Paste blocked',
                      context_menu_blocked: 'Right-click blocked',
                    }[event.event_type] || event.event_type}
                  </span>
                  <strong>{event.count}</strong>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted mt-3">
              No activity events were recorded. Absence of events does not verify continuous focus.
            </p>
          )}
        </section>
      )}
      <PageTitle
        eyebrow={`ATTEMPT ${result.attempt_number} · ${date(result.submitted_at)}`}
        title={result.exam.title}
      >
        Your result is ready. Take a moment to reflect on what you learned.
      </PageTitle>
      <div className="result-summary">
        <div>
          <Badge tone={result.passed ? 'teal' : 'amber'}>
            {result.passed ? 'Passed' : 'Not passed'}
          </Badge>
          <p className="score">
            {number(result.percentage)}
            <span>%</span>
          </p>
          <p>
            {number(result.score)} of {number(result.max_score)} marks · Pass mark{' '}
            {number(result.exam.pass_percentage)}%
          </p>
        </div>
        <dl>
          <div>
            <dt>Correct</dt>
            <dd>{result.correct}</dd>
          </div>
          <div>
            <dt>Wrong</dt>
            <dd>{result.wrong}</dd>
          </div>
          <div>
            <dt>Unanswered</dt>
            <dd>{result.unanswered}</dd>
          </div>
        </dl>
      </div>
      {Number(result.raw_score) < 0 && (
        <Alert tone="info">
          Your raw score was {number(result.raw_score)} after negative marking. The final score is
          floored at zero.
        </Alert>
      )}
      <section className="panel mt-6">
        <h2>Subject-wise performance</h2>
        <p className="muted mt-2">
          Subject percentages have a minimum of zero. Subject marks retain negative deductions.
        </p>
        <PerformanceChart items={result.subjects} subject />
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Subject</th>
                <th>Marks</th>
                <th>Percentage</th>
                <th>Correct / wrong / unanswered</th>
              </tr>
            </thead>
            <tbody>
              {result.subjects.map((item) => (
                <tr key={item.subject}>
                  <th>{item.subject}</th>
                  <td>
                    {number(item.score)} / {number(item.max_score)}
                  </td>
                  <td>{number(item.percentage)}%</td>
                  <td>
                    {item.correct} / {item.wrong} / {item.unanswered}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="section-title mt-8">
        <div>
          <h2>Answer review</h2>
          <p className="muted">Understand the reasoning behind each answer.</p>
        </div>
        <Select
          label="Show answers"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        >
          <option value="all">All answers</option>
          <option value="correct">Correct</option>
          <option value="wrong">Wrong</option>
          <option value="unanswered">Unanswered</option>
        </Select>
      </div>
      {review.length === 0 && (
        <Empty title="No answers in this category">Choose a different filter.</Empty>
      )}
      {review.map((question) => (
        <details className="review-card" key={question.question_id}>
          <summary>
            <span className="review-number">{result.review.indexOf(question) + 1}</span>
            <span>
              {question.prompt}
              <span className="block muted text-sm mt-1">
                {question.subject} · {question.difficulty}
              </span>
            </span>
            <Badge
              tone={question.state === 'correct' ? 'teal' : question.state === 'wrong' ? 'red' : ''}
            >
              {question.state}
            </Badge>
            <strong className="text-sm">{number(question.awarded_marks)} marks</strong>
          </summary>
          <div className="review-body">
            <ul>
              {question.options.map((option) => (
                <li
                  className={
                    option.id === question.correct_option_id
                      ? 'correct-option'
                      : option.id === question.selected_option_id
                        ? 'wrong-option'
                        : ''
                  }
                  key={option.id}
                >
                  <span>{option.text}</span>
                  <span className="text-sm font-semibold">
                    {option.id === question.correct_option_id && 'Correct answer'}
                    {option.id === question.correct_option_id &&
                      option.id === question.selected_option_id &&
                      ' · '}
                    {option.id === question.selected_option_id && 'Your answer'}
                  </span>
                </li>
              ))}
            </ul>
            {question.selected_option_id == null && (
              <p className="muted mt-3">You left this question unanswered.</p>
            )}
            <div className="explanation">
              <strong>Explanation</strong>
              <p>{question.explanation || 'No explanation provided for this question.'}</p>
            </div>
          </div>
        </details>
      ))}
    </>
  );
}
