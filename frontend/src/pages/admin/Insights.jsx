import { useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import { Card, Drawer } from '../../components/ui/index.js';
import { ChartCard } from '../../components/shared/ChartCard';
import { ExamPicker, ResourceState, useAdminList } from '../../components/admin/AdminUI';
import { AdminTable, Field, PageTitle, Pagination } from '../../features/admin/ui';
import {
  attemptDays,
  difficultySummary,
  questionAnalysis,
  scoreDistribution,
} from '../../features/admin/metrics';
import { LegacyResultDetails } from './LegacyResultReview';
import { date, number } from '../../utils/format';
export function AttemptReviewDrawer({ id, onClose }) {
  return (
    <Drawer
      open={id != null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      className="admin-review-drawer"
      title={`Attempt #${id || ''}`}
      description="Server-graded answers and recorded examination activity."
    >
      {id != null && <LegacyResultDetails key={id} admin attemptId={id} />}
    </Drawer>
  );
}
export function StudentDetailDrawer({ student, onClose }) {
  const resource = useResource(
    (signal) =>
      student
        ? get('/admin/results', { student_id: student.id, per_page: 100 }, signal).then((data) => ({
            ...data,
            student_id: student.id,
          }))
        : null,
    [student?.id],
  );
  return (
    <Drawer
      open={!!student}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      className="admin-review-drawer"
      title={student?.name || 'Student details'}
      description={student?.email || 'Examination history and performance.'}
    >
      {student && (
        <ResourceState
          resource={{
            ...resource,
            loading:
              resource.loading || (!resource.error && resource.data?.student_id !== student?.id),
          }}
        >
          {(data) => (
            <>
              <p className="ui-description">
                Latest {data.items.length} of {data.pagination.total} completed attempts. Summary
                statistics below use this displayed sample.
              </p>
              <div className="admin-student-summary">
                <strong>
                  {data.items.length
                    ? `${number(data.items.reduce((sum, item) => sum + Number(item.percentage), 0) / data.items.length)}%`
                    : '—'}
                </strong>
                <span>Average score in this sample</span>
              </div>
              <ChartCard
                kind="line"
                title="Performance trend"
                description="Displayed completed attempts, oldest to newest."
                data={[...data.items].reverse().map((item) => ({
                  name: item.submitted_at.slice(0, 10),
                  value: Number(item.percentage),
                }))}
                unit="%"
              />
              <AdminTable caption="Student attempt history">
                <thead>
                  <tr>
                    <th>Examination</th>
                    <th>Date</th>
                    <th>Score</th>
                    <th>Review</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id}>
                      <td>{item.exam_title}</td>
                      <td>{date(item.submitted_at)}</td>
                      <td>{number(item.percentage)}%</td>
                      <td>
                        <Link to={`/admin/results/${item.id}`}>Review</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </AdminTable>
              <Link className="text-link" to={`/admin/results?student_id=${student.id}`}>
                View all matching results
              </Link>
            </>
          )}
        </ResourceState>
      )}
    </Drawer>
  );
}
export function AdminAnalytics() {
  const [exam, setExam] = useState('');
  const resource = useResource(
    async (signal) => {
      const results = await get(
        '/admin/results',
        { per_page: 100, ...(exam && { exam_id: exam }) },
        signal,
      );
      const reviews = await Promise.all(
        results.items
          .slice(0, 10)
          .map((item) => get(`/admin/results/${item.id}`, undefined, signal)),
      );
      return { results, reviews };
    },
    [exam],
  );
  return (
    <div className="admin-page">
      <PageTitle
        eyebrow="EVIDENCE FOR BETTER LEARNING"
        title="Understand the story behind the score."
      >
        Explore a clearly scoped sample of completed attempts.
      </PageTitle>
      <div className="admin-filter-card">
        <ExamPicker value={exam} onChange={setExam} />
      </div>
      <ResourceState resource={resource}>
        {({ results, reviews }) => {
          const questions = questionAnalysis(reviews);
          const levels = difficultySummary(reviews);
          return (
            <>
              <p className="admin-scope-note">
                Score and participation charts use the latest {results.items.length} of{' '}
                {results.pagination.total} matching completed attempts. Difficulty and question
                analysis use the latest {reviews.length} reviewed attempts; skipped questions count
                as not correct.
              </p>
              <div className="admin-insight-grid">
                <ChartCard
                  title="Score distribution"
                  data={scoreDistribution(results.items)}
                  series={[{ key: 'value', name: 'Attempts' }]}
                />
                <ChartCard
                  title="Attempts over time"
                  kind="line"
                  data={attemptDays(results.items)}
                  series={[{ key: 'value', name: 'Attempts' }]}
                />
                <ChartCard
                  title="Correct answers by difficulty"
                  unit="%"
                  data={reviews.length ? levels : []}
                  series={[{ key: 'value', name: 'Correct' }]}
                />
                <Card>
                  <span className="portal-eyebrow">TIMING INSIGHTS</span>
                  <h2>One attempt. One official clock.</h2>
                  <p className="ui-description">
                    The API records start, deadline and submission times. Per-question durations are
                    not recorded, so a time-per-question chart is unavailable.
                  </p>
                </Card>
              </div>
              <Card>
                <h2>Question-level analysis</h2>
                <p className="ui-description">
                  Historical versions with different question text are shown separately.
                </p>
                <AdminTable caption="Question difficulty analysis">
                  <thead>
                    <tr>
                      <th>Question</th>
                      <th>Difficulty</th>
                      <th>Responses</th>
                      <th>Correct</th>
                    </tr>
                  </thead>
                  <tbody>
                    {questions.map((item) => (
                      <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>{item.difficulty}</td>
                        <td>{item.seen}</td>
                        <td>{item.value}%</td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </Card>
            </>
          );
        }}
      </ResourceState>
    </div>
  );
}
export function AdminAuditLog() {
  const list = useAdminList('/admin/audit-logs', { actor_id: '' }, 20);
  const [actor, setActor] = useState(list.values.actor_id);
  return (
    <div className="admin-page">
      <PageTitle eyebrow="ACCOUNTABILITY, MADE CLEAR" title="Audit log">
        A record of administrative actions and system activity.
      </PageTitle>
      <form
        className="admin-filter-card"
        onSubmit={(event) => {
          event.preventDefault();
          list.update({ actor_id: actor });
        }}
      >
        <Field
          label="Actor ID"
          type="number"
          min="1"
          max="999999999"
          value={actor}
          onChange={(event) => setActor(event.target.value)}
        />
        <button className="btn btn-primary">Apply filter</button>
        <button
          type="button"
          className="btn btn-outline"
          onClick={() => {
            setActor('');
            list.update({ actor_id: '' });
          }}
        >
          Clear
        </button>
      </form>
      <ResourceState resource={list}>
        {(data) => (
          <>
            <AdminTable caption="Audit events">
              <thead>
                <tr>
                  <th>Event</th>
                  <th>Actor</th>
                  <th>Record</th>
                  <th>Time</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.action}</strong>
                      <small className="block muted">Request {item.request_id}</small>
                    </td>
                    <td>{item.actor_id ? `#${item.actor_id}` : 'System'}</td>
                    <td>
                      {item.entity_type || '—'} {item.entity_id ? `#${item.entity_id}` : ''}
                    </td>
                    <td>{date(item.created_at)}</td>
                    <td>
                      <details>
                        <summary>View metadata</summary>
                        <pre className="admin-json">
                          {JSON.stringify(item.metadata || {}, null, 2)}
                        </pre>
                      </details>
                    </td>
                  </tr>
                ))}
              </tbody>
            </AdminTable>
            <Pagination value={data.pagination} onChange={(page) => list.update({ page })} />
          </>
        )}
      </ResourceState>
    </div>
  );
}
