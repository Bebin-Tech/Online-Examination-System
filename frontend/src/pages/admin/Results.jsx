import { AttemptReviewDrawer } from './Insights';
import { AdminTable } from '../../features/admin/ui';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { client } from '../../api/client';
import {
  Alert,
  Badge,
  Empty,
  Failure,
  Field,
  PageTitle,
  Pagination,
  Select,
} from '../../features/admin/ui';
import {
  ExamPicker,
  PendingNotice,
  ResourceState,
  useAdminList,
} from '../../components/admin/AdminUI';
import { date, number, subjects } from '../../utils/format';
import { downloadBlob } from '../../utils/admin';
import { ResultDetails } from '../Results';
import { useToasts } from '../../store/toasts';

export function AdminResults() {
  const list = useAdminList('/admin/results', {
    search: '',
    exam_id: '',
    student_id: '',
    subject: '',
    passed: '',
    date_from: '',
    date_to: '',
    sort: 'submitted_at',
    direction: 'desc',
  });
  const [draft, setDraft] = useState(list.values);
  const appliedKey = JSON.stringify(list.values);
  useEffect(() => setDraft(JSON.parse(appliedKey)), [appliedKey]);
  const [reviewId, setReviewId] = useState(null);
  const [exporting, setExporting] = useState('');
  const [error, setError] = useState(null);
  function apply(event) {
    event.preventDefault();
    list.update(draft);
  }
  async function exportFile(format) {
    setExporting(format);
    setError(null);
    const { page: _page, per_page: _perPage, ...filters } = list.query;
    try {
      const response = await client.get('/admin/results/export', {
        params: { ...filters, format },
        responseType: 'blob',
        timeout: 60000,
      });
      downloadBlob(
        response.data,
        `exam-results-${new Date().toISOString().slice(0, 10)}.${format}`,
      );
      useToasts.getState().add(`${format.toUpperCase()} export downloaded.`);
    } catch (err) {
      // JSON error envelopes arrive as Blobs when a download fails.
      if (err.response?.data instanceof Blob) {
        try {
          const envelope = JSON.parse(await err.response.data.text());
          err.message = envelope.message || err.message;
        } catch {
          /* Keep the sanitized transport message. */
        }
      }
      setError(err);
    } finally {
      setExporting('');
    }
  }
  const edit = (key, value) => setDraft({ ...draft, [key]: value });
  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRATION · REPORTS"
        title="Results and reports"
        action={
          <div className="flex gap-2">
            <button
              className="btn btn-outline"
              disabled={!!exporting || list.loading || !!list.error}
              onClick={() => exportFile('csv')}
            >
              {exporting === 'csv' ? 'Exporting…' : 'Export CSV'}
            </button>
            <button
              className="btn btn-primary"
              disabled={!!exporting || list.loading || !!list.error}
              onClick={() => exportFile('pdf')}
            >
              {exporting === 'pdf' ? 'Exporting…' : 'Export PDF'}
            </button>
          </div>
        }
      >
        Exports use the applied filters across all matching pages. Limits: 5,000 CSV rows or 200 PDF
        rows.
      </PageTitle>
      <form className="panel report-filters mb-6" onSubmit={apply}>
        <div className="form-grid report-grid">
          <Field
            label="Search Student or examination"
            type="search"
            maxLength={100}
            value={draft.search}
            onChange={(event) => edit('search', event.target.value)}
          />
          <ExamPicker value={draft.exam_id} onChange={(value) => edit('exam_id', value)} />
          <Field
            label="Student ID"
            type="number"
            min="1"
            max="999999999"
            value={draft.student_id}
            onChange={(event) => edit('student_id', event.target.value)}
          />
          <Select
            label="Subject"
            value={draft.subject}
            onChange={(event) => edit('subject', event.target.value)}
          >
            <option value="">All subjects</option>
            {subjects.map((subject) => (
              <option key={subject}>{subject}</option>
            ))}
          </Select>
          <Select
            label="Outcome"
            value={draft.passed}
            onChange={(event) => edit('passed', event.target.value)}
          >
            <option value="">All outcomes</option>
            <option value="true">Passed</option>
            <option value="false">Not passed</option>
          </Select>
          <Field
            label="From date (UTC)"
            type="date"
            value={draft.date_from}
            onChange={(event) => edit('date_from', event.target.value)}
          />
          <Field
            label="Through date (UTC)"
            type="date"
            value={draft.date_to}
            onChange={(event) => edit('date_to', event.target.value)}
          />
          <Select
            label="Sort by"
            value={draft.sort}
            onChange={(event) => edit('sort', event.target.value)}
          >
            {[
              ['submitted_at', 'Submission date'],
              ['score', 'Score'],
              ['percentage', 'Percentage'],
              ['student_name', 'Student name'],
              ['exam_title', 'Examination'],
            ].map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
          <Select
            label="Direction"
            value={draft.direction}
            onChange={(event) => edit('direction', event.target.value)}
          >
            <option value="desc">Descending</option>
            <option value="asc">Ascending</option>
          </Select>
        </div>
        <div className="flex flex-wrap gap-3">
          <button className="btn btn-primary">Apply report filters</button>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              const empty = Object.fromEntries(
                Object.keys(draft).map((key) => [
                  key,
                  key === 'sort' ? 'submitted_at' : key === 'direction' ? 'desc' : '',
                ]),
              );
              setDraft(empty);
              list.update(empty);
            }}
          >
            Clear filters
          </button>
        </div>
        <p className="hint mt-3">
          Date ranges include the entire final UTC day. Subject filters select attempts containing
          that subject; the score remains the complete attempt score.
        </p>
      </form>
      <AttemptReviewDrawer id={reviewId} onClose={() => setReviewId(null)} />
      {error && <Failure error={error} />}
      <ResourceState resource={list}>
        {(data) => (
          <>
            <PendingNotice pending={data.expirations_pending} reload={list.reload} />
            <p className="muted text-sm mb-3">
              {data.pagination.total} matching completed attempts
            </p>
            {data.items.length ? (
              <div className="panel table-wrap">
                <AdminTable
                  caption="Administrator results"
                  columnKeys={[
                    'student_name',
                    'exam_title',
                    'submitted_at',
                    'percentage',
                    'passed',
                    'actions',
                  ]}
                  sort={{ key: list.values.sort, direction: list.values.direction }}
                  onSort={(next) => list.update({ sort: next.key, direction: next.direction })}
                >
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Examination</th>
                      <th>Submitted</th>
                      <th>Score</th>
                      <th>Outcome</th>
                      <th>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((item) => (
                      <tr key={item.id} onClick={() => setReviewId(item.id)}>
                        <td>
                          <strong>{item.student_name}</strong>
                          <span className="block muted text-sm">
                            {item.student_email} · #{item.student_id}
                          </span>
                        </td>
                        <td>
                          {item.exam_title}
                          <span className="block muted text-sm">
                            Attempt {item.attempt_number} · #{item.id}
                          </span>
                        </td>
                        <td>{date(item.submitted_at)}</td>
                        <td>
                          {number(item.score)} / {number(item.max_score)}
                          <span className="block muted text-sm">{number(item.percentage)}%</span>
                        </td>
                        <td>
                          <Badge tone={item.passed ? 'teal' : 'amber'}>
                            {item.passed ? 'Passed' : 'Not passed'}
                          </Badge>
                        </td>
                        <td>
                          <Link className="text-link" to={`/admin/results/${item.id}`}>
                            Review
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </div>
            ) : (
              <Empty title="No matching results">
                Adjust your filters or wait for Students to submit an attempt.
              </Empty>
            )}
            <Pagination value={data.pagination} onChange={(page) => list.update({ page })} />
          </>
        )}
      </ResourceState>
    </>
  );
}
export function AdminResultReview() {
  return <ResultDetails admin />;
}
