import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { get, post } from '../api/client';
import { useResource } from '../hooks/useResource';
import {
  Alert,
  Empty,
  Failure,
  Loading,
  Modal,
  PageTitle,
  Pagination,
  Select,
} from '../components/UI';
import { ExamCard } from '../components/ExamCard';
import { date, number, subjects } from '../utils/format';
import { useSession } from '../store/session';

export function Exams() {
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const subject = params.get('subject') || '';
  const availability = params.get('availability') || '';
  const search = params.get('search') || '';
  const [draft, setDraft] = useState(search);
  const resource = useResource(
    (signal) =>
      get(
        '/exams',
        {
          page,
          per_page: 9,
          ...(subject && { subject }),
          ...(availability && { availability }),
          ...(search && { search }),
        },
        signal,
      ),
    [page, subject, availability, search],
  );
  function update(key, value) {
    const next = new URLSearchParams(params);
    next.delete('page');
    value ? next.set(key, value) : next.delete(key);
    setParams(next);
  }
  return (
    <>
      <PageTitle eyebrow="PREPARE. PARTICIPATE. PROGRESS." title="Examinations">
        Choose an exam and review its instructions before you begin.
      </PageTitle>
      <form
        className="filter-row"
        onSubmit={(event) => {
          event.preventDefault();
          update('search', draft.trim());
        }}
      >
        <div className="field grow">
          <label htmlFor="exam-search">Find an examination</label>
          <input
            id="exam-search"
            type="search"
            placeholder="Search by title…"
            maxLength={100}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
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
          label="Availability"
          value={availability}
          onChange={(event) => update('availability', event.target.value)}
        >
          <option value="">All examinations</option>
          {[
            ['available', 'Available now'],
            ['upcoming', 'Upcoming'],
            ['in_progress', 'In progress'],
            ['expired', 'Closed'],
            ['exhausted', 'Attempts used'],
          ].map(([value, label]) => (
            <option value={value} key={value}>
              {label}
            </option>
          ))}
        </Select>
        <button className="btn btn-primary">Search</button>
      </form>
      {resource.loading ? (
        <Loading />
      ) : resource.error ? (
        <Failure error={resource.error} retry={resource.reload} />
      ) : (
        <>
          {resource.data.expirations_pending && (
            <Alert tone="info">
              Expired attempts are being finalized. Refresh to update availability.
            </Alert>
          )}
          {resource.data.items.length ? (
            <div className="exam-grid">
              {resource.data.items.map((exam) => (
                <ExamCard exam={exam} key={exam.id} />
              ))}
            </div>
          ) : (
            <Empty title="No matching examinations">
              Try a different subject or availability filter.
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
export function ExamDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState(null);
  const resource = useResource((signal) => get(`/exams/${id}`, undefined, signal), [id]);
  async function start() {
    setStarting(true);
    setError(null);
    try {
      const data = await post(`/exams/${id}/start`);
      useSession.getState().mergeSession(data.session);
      navigate(`/attempts/${data.attempt.id}`, { state: { initialAttempt: data.attempt } });
    } catch (err) {
      setError(err);
      setConfirm(false);
      resource.reload();
    } finally {
      setStarting(false);
    }
  }
  if (resource.loading) return <Loading />;
  if (resource.error) return <Failure error={resource.error} retry={resource.reload} />;
  const { exam } = resource.data;
  return (
    <>
      <Link className="text-link" to="/exams">
        All examinations
      </Link>
      <PageTitle eyebrow="EXAMINATION BRIEF" title={exam.title}>
        {exam.description}
      </PageTitle>
      {error && <Failure error={error} />}
      <div className="detail-grid">
        <section className="panel">
          <h2>Before you begin</h2>
          <p className="whitespace-pre-wrap mt-4 leading-relaxed">
            {exam.instructions || 'Read each question carefully and select one answer.'}
          </p>
          <div className="divider" />
          <h3>How your attempt works</h3>
          <p className="muted text-sm mt-3">
            Tab changes, fullscreen exits, and blocked copy/paste or right-click actions are
            recorded for instructor review. Use the fullscreen button during the attempt when your
            browser supports it. These activity signals do not automatically change your grade.
          </p>
          <ul className="bullet-list">
            <li>
              Your timer starts when you select Begin examination. It continues if you close this
              page.
            </li>
            <li>
              Answers save every 10 seconds and when you move between questions. Check the save
              status before leaving.
            </li>
            <li>You can resume the same active attempt after refreshing or signing in again.</li>
            <li>
              At the deadline, answering stops and saved answers are submitted. The exam closing
              time may shorten the stated duration.
            </li>
            <li>
              Use one tab per attempt. Conflicting saves require you to reload the server's saved
              version.
            </li>
          </ul>
        </section>
        <aside className="panel exam-facts">
          <h2>At a glance</h2>
          <dl>
            {[
              ['Duration', `${exam.duration_minutes} minutes`],
              ['Questions', exam.question_count],
              ['Maximum marks', number(exam.max_score)],
              ['Pass percentage', `${number(exam.pass_percentage)}%`],
              [
                'Negative marking',
                exam.negative_marking_enabled
                  ? `${number(exam.negative_marks)} marks per wrong answer`
                  : 'None',
              ],
              ['Opens', date(exam.starts_at)],
              ['Closes', date(exam.ends_at)],
              ['Attempts left', `${exam.attempts_remaining} of ${exam.attempt_limit}`],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {exam.can_resume ? (
            <Link className="btn btn-primary w-full" to={`/attempts/${exam.active_attempt_id}`}>
              Resume examination
            </Link>
          ) : (
            <button
              className="btn btn-primary w-full"
              disabled={!exam.can_start}
              onClick={() => setConfirm(true)}
            >
              {exam.can_start
                ? 'Start examination'
                : exam.availability === 'upcoming'
                  ? 'Not open yet'
                  : 'Unavailable'}
            </button>
          )}
        </aside>
      </div>
      <Modal open={confirm} title="Ready to begin?" onClose={() => !starting && setConfirm(false)}>
        <p>
          Your timer starts immediately and continues while you are away. Allow up to{' '}
          {exam.duration_minutes} minutes in a quiet space with a reliable connection.
        </p>
        <div className="modal-actions">
          <button className="btn btn-outline" disabled={starting} onClick={() => setConfirm(false)}>
            Keep preparing
          </button>
          <button className="btn btn-primary" disabled={starting} onClick={start}>
            {starting ? 'Starting…' : 'Begin examination'}
          </button>
        </div>
      </Modal>
    </>
  );
}
