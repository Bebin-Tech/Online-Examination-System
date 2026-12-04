import { ExamQuickActions } from '../../features/admin/actions';
import { Stepper } from '../../components/ui/index.js';
import { AdminTable } from '../../features/admin/ui';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { api, get, post } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import {
  Alert,
  Badge,
  Empty,
  Failure,
  Field,
  Loading,
  Modal,
  PageTitle,
  Pagination,
  Select,
} from '../../features/admin/ui';
import { Check, ResourceState, TextArea, useAdminList } from '../../components/admin/AdminUI';
import { date, formError, number } from '../../utils/format';
import { examBody, examSchema, toLocalInput } from '../../utils/admin';
import { useToasts } from '../../store/toasts';

export function AdminExams() {
  const list = useAdminList('/admin/exams', { search: '', status: '', is_active: '' });
  const [search, setSearch] = useState(list.values.search);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api('DELETE', `/admin/exams/${target.id}`, {});
      setTarget(null);
      list.reload();
      useToasts
        .getState()
        .add('Examination removed from the catalog. Historical results are preserved.');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="ADMINISTRATION"
        title="Examinations"
        action={
          <Link className="btn btn-primary" to="/admin/exams/new">
            Create examination
          </Link>
        }
      >
        Set schedules, marking rules, and availability.
      </PageTitle>
      <form
        className="filter-row"
        onSubmit={(event) => {
          event.preventDefault();
          list.update({ search: search.trim() });
        }}
      >
        <Field
          label="Exam title"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
        />
        <Select
          label="Publication"
          value={list.values.status}
          onChange={(event) => list.update({ status: event.target.value })}
        >
          <option value="">All statuses</option>
          {['draft', 'published', 'archived'].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
        <Select
          label="Activation"
          value={list.values.is_active}
          onChange={(event) => list.update({ is_active: event.target.value })}
        >
          <option value="">Any activation</option>
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </Select>
        <button className="btn btn-primary">Search</button>
      </form>
      <ResourceState resource={list}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="panel table-wrap">
                <AdminTable>
                  <thead>
                    <tr>
                      <th>Examination</th>
                      <th>Schedule</th>
                      <th>Settings</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((exam) => (
                      <tr key={exam.id}>
                        <td>
                          <strong>{exam.title}</strong>
                          <span className="block muted text-sm">#{exam.id}</span>
                        </td>
                        <td>
                          <span className="block">{date(exam.starts_at)}</span>
                          <span className="muted text-sm">to {date(exam.ends_at)}</span>
                        </td>
                        <td>
                          {exam.duration_minutes} min
                          <span className="block muted text-sm">
                            Pass {number(exam.pass_percentage)}% · {exam.attempt_limit} attempts
                          </span>
                        </td>
                        <td>
                          <Badge tone={exam.status === 'published' && exam.is_active ? 'teal' : ''}>
                            {exam.status}
                          </Badge>
                          <span className="block muted text-sm">
                            {exam.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          <div className="table-actions">
                            <ExamQuickActions exam={exam} onSaved={list.reload} />
                            <Link className="text-link" to={`/admin/exams/${exam.id}/edit`}>
                              Edit
                            </Link>
                            <Link className="text-link" to={`/admin/questions?exam_id=${exam.id}`}>
                              Questions
                            </Link>
                            <button
                              className="text-link danger-link"
                              onClick={() => {
                                setTarget(exam);
                                setError(null);
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </div>
            ) : (
              <Empty title="No examinations found">
                Create an examination or change your filters.
              </Empty>
            )}
            <Pagination value={data.pagination} onChange={(page) => list.update({ page })} />
          </>
        )}
      </ResourceState>
      <Modal open={!!target} title="Remove examination?" onClose={() => !busy && setTarget(null)}>
        <p>
          Remove “{target?.title}” from the catalog and prevent new starts. Existing attempts and
          historical results remain intact. This removal cannot be undone from this interface; use
          the archived status instead if you plan to reuse the examination.
        </p>
        {error && <Failure error={error} />}
        <div className="modal-actions">
          <button className="btn btn-outline" disabled={busy} onClick={() => setTarget(null)}>
            Cancel
          </button>
          <button className="btn btn-danger" disabled={busy} onClick={remove}>
            {busy ? 'Removing…' : 'Remove examination'}
          </button>
        </div>
      </Modal>
    </>
  );
}
export function AdminExamEditor() {
  const { id } = useParams();
  const resource = useResource(
    (signal) =>
      id ? get(`/admin/exams/${id}`, undefined, signal) : Promise.resolve({ exam: null }),
    [id],
  );
  if (resource.loading) return <Loading />;
  if (resource.error) return <Failure error={resource.error} retry={resource.reload} />;
  return <ExamForm key={id || 'new'} exam={resource.data.exam} />;
}
function ExamForm({ exam }) {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const defaults = exam
    ? { ...exam, starts_at: toLocalInput(exam.starts_at), ends_at: toLocalInput(exam.ends_at) }
    : {
        title: '',
        description: '',
        instructions: '',
        starts_at: toLocalInput(new Date(Date.now() + 3600000)),
        ends_at: toLocalInput(new Date(Date.now() + 7200000)),
        duration_minutes: 30,
        pass_percentage: '40.00',
        marks_per_question: '2.00',
        negative_marks: '0.00',
        negative_marking_enabled: false,
        attempt_limit: 1,
        shuffle_questions: true,
        shuffle_options: true,
        status: 'draft',
        is_active: true,
      };
  const {
    register,
    handleSubmit,
    trigger,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(examSchema), defaultValues: defaults });
  const status = watch('status');
  const values = watch();
  const stepFields = [
    ['title', 'description', 'instructions'],
    ['starts_at', 'ends_at', 'duration_minutes', 'attempt_limit'],
    ['pass_percentage', 'marks_per_question', 'negative_marks'],
  ];
  async function nextStep() {
    if (await trigger(stepFields[step], { shouldFocus: true }))
      setStep((value) => Math.min(3, value + 1));
  }
  useEffect(() => {
    if (status === 'archived') setValue('is_active', false, { shouldDirty: true });
  }, [status, setValue]);
  async function save(values) {
    setBusy(true);
    try {
      const data = examBody(values);
      const { exam: saved } = exam
        ? await api('PUT', `/admin/exams/${exam.id}`, data)
        : await post('/admin/exams', data);
      useToasts
        .getState()
        .add(
          exam
            ? 'Examination updated.'
            : 'Draft examination created. Add questions before publishing.',
        );
      navigate(exam ? '/admin/exams' : `/admin/exams/${saved.id}/edit`, { replace: true });
    } catch (error) {
      formError(error, setError);
      const invalidStep = stepFields.findIndex((fields) =>
        fields.some((field) => error.fields?.[field]),
      );
      if (invalidStep >= 0) setStep(invalidStep);
      if (!exam && (!error.response || error.status >= 500)) setUncertain(true);
    } finally {
      setBusy(false);
      setPending(null);
    }
  }
  return (
    <>
      <Link className="text-link" to="/admin/exams">
        All examinations
      </Link>
      <PageTitle
        eyebrow={exam ? `EXAMINATION #${exam.id}` : 'NEW EXAMINATION'}
        title={exam ? 'Edit examination' : 'Create examination'}
      >
        Schedules use your browser timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).
      </PageTitle>
      <Stepper
        steps={['Basics', 'Schedule', 'Rules', 'Review']}
        current={step}
        onStepChange={setStep}
      />
      <form
        className="admin-form admin-wizard"
        noValidate
        onSubmit={(event) => {
          if (step < 3) {
            event.preventDefault();
            nextStep();
          } else
            handleSubmit(
              (values) =>
                values.status === 'published' && values.is_active
                  ? setPending(values)
                  : save(values),
              (invalid) =>
                setStep(
                  Math.max(
                    0,
                    stepFields.findIndex((fields) => fields.some((field) => invalid[field])),
                  ),
                ),
            )(event);
        }}
      >
        {errors.root && <Alert>{errors.root.message}</Alert>}
        {uncertain && (
          <Alert tone="warning">
            Creation could not be confirmed. Check the{' '}
            <Link className="text-link" to="/admin/exams">
              examination catalog
            </Link>{' '}
            before creating another copy.
          </Alert>
        )}
        <fieldset disabled={busy || isSubmitting}>
          <div className="admin-editor-grid">
            <section className="panel" hidden={step !== 0}>
              <h2>Examination details</h2>
              <Field
                label="Title"
                registration={register('title')}
                error={errors.title}
                maxLength={200}
              />
              <TextArea
                label="Description"
                registration={register('description')}
                error={errors.description}
                rows={3}
                maxLength={4000}
              />
              <TextArea
                label="Student instructions"
                registration={register('instructions')}
                error={errors.instructions}
                rows={6}
                maxLength={8000}
              />
            </section>
            <section className="panel" hidden={step !== 1}>
              <h2>Schedule</h2>
              <p className="ui-description">
                Times use your local timezone. Closing time may shorten the examination duration.
              </p>
              <div className="form-grid">
                <Field
                  label="Opens at"
                  type="datetime-local"
                  step="1"
                  registration={register('starts_at')}
                  error={errors.starts_at}
                />
                <Field
                  label="Closes at"
                  type="datetime-local"
                  step="1"
                  registration={register('ends_at')}
                  error={errors.ends_at}
                />
                <Field
                  label="Duration (minutes)"
                  type="number"
                  min="1"
                  max="480"
                  registration={register('duration_minutes')}
                  error={errors.duration_minutes}
                />
                <Field
                  label="Attempt limit"
                  type="number"
                  min="1"
                  max="65535"
                  registration={register('attempt_limit')}
                  error={errors.attempt_limit}
                />
              </div>
            </section>
            <section className="panel" hidden={step !== 2}>
              <h2>Marking and rules</h2>
              <div className="form-grid">
                <Field
                  label="Pass percentage"
                  inputMode="decimal"
                  registration={register('pass_percentage')}
                  error={errors.pass_percentage}
                />
                <Field
                  label="Default marks per question"
                  inputMode="decimal"
                  registration={register('marks_per_question')}
                  error={errors.marks_per_question}
                />
              </div>
              <Check
                label="Enable negative marking"
                registration={register('negative_marking_enabled')}
              />
              <Field
                label="Default penalty per wrong answer"
                inputMode="decimal"
                registration={register('negative_marks')}
                error={errors.negative_marks}
                hint="Use zero when negative marking is disabled."
              />
              <Check label="Shuffle question order" registration={register('shuffle_questions')} />
              <Check label="Shuffle options" registration={register('shuffle_options')} />
            </section>
            <section className="panel" hidden={step !== 3}>
              <h2>Review and publish</h2>
              <dl className="admin-review-facts">
                {[
                  ['Title', values.title],
                  ['Opens', values.starts_at],
                  ['Closes', values.ends_at],
                  ['Duration', `${values.duration_minutes} minutes`],
                  ['Pass mark', `${values.pass_percentage}%`],
                  ['Attempts', values.attempt_limit],
                  ['Default marks', values.marks_per_question],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              <Select
                label="Publication status"
                registration={register('status')}
                error={errors.status}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </Select>
              <Check
                label="Active and available to Students within its schedule"
                registration={register('is_active')}
                disabled={status === 'archived'}
              />
              <p className="hint">
                Publishing requires 1–500 active, valid questions. Existing attempts retain their
                original question and marking snapshots.
              </p>
              {exam && (
                <Link className="text-link block mt-4" to={`/admin/questions?exam_id=${exam.id}`}>
                  Manage this examination's questions
                </Link>
              )}
            </section>
          </div>
          <div className="form-actions">
            {step > 0 && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setStep((value) => value - 1)}
              >
                Previous step
              </button>
            )}
            {step < 3 && (
              <button type="button" className="btn btn-primary" onClick={nextStep}>
                Continue
              </button>
            )}
            <Link className="btn btn-outline" to="/admin/exams">
              Cancel
            </Link>
            <button
              hidden={step !== 3}
              className="btn btn-primary"
              disabled={busy || isSubmitting || uncertain}
            >
              {busy ? 'Saving…' : 'Save examination'}
            </button>
          </div>
        </fieldset>
      </form>
      <Modal
        open={!!pending}
        title="Save a published examination?"
        onClose={() => !busy && setPending(null)}
      >
        <p>
          This makes the examination available according to its schedule and attempt rules. Check
          its question set and marking settings before proceeding.
        </p>
        <div className="modal-actions">
          <button className="btn btn-outline" disabled={busy} onClick={() => setPending(null)}>
            Review settings
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={() => save(pending)}>
            {busy ? 'Saving…' : 'Save published examination'}
          </button>
        </div>
      </Modal>
    </>
  );
}
