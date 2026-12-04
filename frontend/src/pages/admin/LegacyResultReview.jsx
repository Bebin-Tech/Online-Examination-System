import { AdminTable } from '../../features/admin/ui';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { get } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import { Alert, Badge, Empty, Failure, Loading, PageTitle, Select } from '../../features/admin/ui';
import { ChartCard } from '../../components/shared/ChartCard';
import { FormattedText } from '../../components/shared/FormattedText';
import { date, number } from '../../utils/format';
export function LegacyResultDetails({ admin = false, attemptId }) {
  const params = useParams();
  const id = attemptId || params.id;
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
          <ol className="admin-timeline" aria-label="Attempt timeline">
            {[
              ['Started', result.started_at],
              ['Scheduled deadline', result.deadline_at],
              ['Submitted', result.submitted_at],
            ].map(([label, value]) => (
              <li key={label}>
                <strong>{label}</strong>
                <time dateTime={value || undefined}>{value ? date(value) : 'Not recorded'}</time>
              </li>
            ))}
          </ol>
          <p className="muted text-sm mt-2">
            Browser-reported signals are context for review. They do not prove misconduct and do not
            change grading automatically. Individual activity timestamps are not recorded by the
            current service.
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
        Review the graded outcome and supporting answer history.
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
        <ChartCard
          kind="bar"
          title="Subject percentages"
          unit="%"
          data={result.subjects.map((item) => ({
            name: item.subject,
            value: Number(item.percentage),
          }))}
          series={[{ key: 'value', name: 'Score' }]}
        />
        <div className="table-wrap">
          <AdminTable>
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
          </AdminTable>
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
              <FormattedText>{question.prompt}</FormattedText>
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
                  <FormattedText>{option.text}</FormattedText>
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
              <p>
                <FormattedText>
                  {question.explanation || 'No explanation provided for this question.'}
                </FormattedText>
              </p>
            </div>
          </div>
        </details>
      ))}
    </>
  );
}
