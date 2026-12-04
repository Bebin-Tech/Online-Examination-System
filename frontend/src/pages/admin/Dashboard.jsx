import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, BookOpen, CheckCircle2, TrendingUp, UsersRound } from 'lucide-react';
import { get } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import { StatCard, Card, Button } from '../../components/ui/index.js';
import { ChartCard } from '../../components/shared/ChartCard';
import { ExamPicker, PendingNotice, ResourceState } from '../../components/admin/AdminUI';
import { AdminTable, Field, PageTitle } from '../../features/admin/ui';
import { date, number } from '../../utils/format';
import { nonempty } from '../../utils/admin';
import { attemptDays, difficultySummary } from '../../features/admin/metrics';
export function AdminDashboard() {
  const [draft, setDraft] = useState({ exam_id: '', date_from: '', date_to: '' });
  const [filters, setFilters] = useState({});
  const resource = useResource(
    async (signal) => {
      const [stats, students, exams, results, audit] = await Promise.all([
        get('/admin/stats', filters, signal),
        get('/admin/students', { per_page: 1 }, signal),
        get('/admin/exams', { per_page: 1 }, signal),
        get('/admin/results', { ...filters, per_page: 100 }, signal),
        get('/admin/audit-logs', { per_page: 6 }, signal),
      ]);
      const reviews = await Promise.all(
        results.items
          .slice(0, 10)
          .map((item) => get(`/admin/results/${item.id}`, undefined, signal)),
      );
      return { stats, students, exams, results, audit, reviews };
    },
    [JSON.stringify(filters)],
  );
  return (
    <div className="admin-page">
      <PageTitle
        eyebrow="YOUR CAMPUS, IN PERSPECTIVE"
        title="A clear view. A confident next step."
        action={
          <Button asChild>
            <Link to="/admin/exams/new">Create examination</Link>
          </Button>
        }
      >
        Understand participation, support your students and shape what comes next.
      </PageTitle>
      <form
        className="admin-filter-card"
        onSubmit={(event) => {
          event.preventDefault();
          setFilters(nonempty(draft));
        }}
      >
        <ExamPicker value={draft.exam_id} onChange={(exam_id) => setDraft({ ...draft, exam_id })} />
        <Field
          label="From date (UTC)"
          type="date"
          value={draft.date_from}
          onChange={(event) => setDraft({ ...draft, date_from: event.target.value })}
        />
        <Field
          label="Through date (UTC)"
          type="date"
          value={draft.date_to}
          onChange={(event) => setDraft({ ...draft, date_to: event.target.value })}
        />
        <Button type="submit">Apply filters</Button>
      </form>
      <ResourceState resource={resource}>
        {(data) => (
          <>
            <PendingNotice pending={data.stats.expirations_pending} reload={resource.reload} />
            <div className="admin-kpis">
              {[
                [UsersRound, 'Students', data.students.pagination.total, 'All registered students'],
                [
                  BookOpen,
                  'Examinations',
                  data.exams.pagination.total,
                  'All catalogued examinations',
                ],
                [
                  Award,
                  'Completed attempts',
                  data.stats.completed_attempts,
                  'Within the applied filters',
                ],
                [
                  TrendingUp,
                  'Average score',
                  data.stats.average_percentage == null
                    ? '—'
                    : `${number(data.stats.average_percentage)}%`,
                  'Within the applied filters',
                ],
                [
                  CheckCircle2,
                  'Pass rate',
                  data.stats.pass_rate == null ? '—' : `${number(data.stats.pass_rate)}%`,
                  `${data.stats.passed_attempts} passed attempts`,
                ],
              ].map(([icon, label, value, note]) => (
                <StatCard key={label} icon={icon} label={label} value={value} note={note} />
              ))}
            </div>
            <div className="admin-insight-grid">
              <ChartCard
                kind="line"
                title="Participation over time"
                description="Latest 100 matching completed attempts, grouped by UTC submission day."
                data={attemptDays(data.results.items)}
                series={[{ key: 'value', name: 'Attempts' }]}
              />
              <ChartCard
                kind="donut"
                title="Outcomes at a glance"
                description="All completed attempts within the applied filters."
                data={
                  data.stats.completed_attempts
                    ? [
                        { name: 'Passed', value: data.stats.passed_attempts, tone: 'success' },
                        { name: 'Not passed', value: data.stats.failed_attempts, tone: 'danger' },
                      ]
                    : []
                }
                series={[{ key: 'value', name: 'Attempts' }]}
              />
              <ChartCard
                kind="bar"
                title="Average score by examination"
                description="Up to 100 examinations with the most completed attempts."
                data={data.stats.attempts_per_exam.map((item) => ({
                  name: item.exam_title,
                  value: Number(item.average_percentage),
                }))}
                unit="%"
                series={[{ key: 'value', name: 'Average score' }]}
              />
              <Card className="admin-quick-links">
                <span className="portal-eyebrow">MAKE ROOM FOR PROGRESS</span>
                <h2>Your next steps.</h2>
                <p>Keep your question sets clear and your examinations ready.</p>
                <Link to="/admin/questions">Manage the question bank</Link>
                <Link to="/admin/analytics">Explore difficulty & score analysis</Link>
                <Link to="/admin/results">Review results and activity</Link>
              </Card>
              <ChartCard
                kind="bar"
                title="Attempts by examination"
                description="Completed attempts across the applied filters; up to 100 examinations."
                data={data.stats.attempts_per_exam.map((item) => ({
                  name: item.exam_title,
                  value: Number(item.attempts),
                }))}
                series={[{ key: 'value', name: 'Attempts' }]}
              />
              <ChartCard
                kind="bar"
                title="Difficulty analysis"
                description={`Correct-answer rate across the latest ${data.reviews.length} reviewed attempts. Skipped answers count as not correct; levels without observations are omitted.`}
                data={difficultySummary(data.reviews)}
                unit="%"
                series={[{ key: 'value', name: 'Correct' }]}
              />
            </div>
            <div className="admin-insight-grid">
              <Card>
                <div className="admin-section-heading">
                  <h2>Top performers</h2>
                  <Link to="/admin/results">All results</Link>
                </div>
                <AdminTable caption="Top performers">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Attempts</th>
                      <th>Average</th>
                      <th>Best</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.stats.top_performers.map((item, index) => (
                      <tr key={item.student_id}>
                        <td>
                          <span className="admin-rank">{index + 1}</span>
                          {item.student_name}
                        </td>
                        <td>{item.attempts}</td>
                        <td>{number(item.average_percentage)}%</td>
                        <td>{number(item.best_percentage)}%</td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </Card>
              <Card>
                <div className="admin-section-heading">
                  <h2>Recent activity</h2>
                  <Link to="/admin/audit-logs">Audit log</Link>
                </div>
                <ol className="admin-activity-feed">
                  {data.audit.items.map((item) => (
                    <li key={item.id}>
                      <span />
                      <div>
                        <strong>{item.action.replaceAll('.', ' · ').replaceAll('_', ' ')}</strong>
                        <p>
                          {item.actor_id ? `Administrator #${item.actor_id}` : 'System'} ·{' '}
                          {date(item.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
                {!data.audit.items.length && (
                  <p className="ui-description">No recorded activity yet.</p>
                )}
              </Card>
            </div>
          </>
        )}
      </ResourceState>
    </div>
  );
}
