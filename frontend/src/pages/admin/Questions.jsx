import { BankBulkActions } from '../../features/admin/actions';
import {
  LiveQuestionPreview,
  QuestionSidebar,
  RichTextField,
} from '../../features/admin/QuestionTools';
import { AdminTable } from '../../features/admin/ui';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
import {
  Check,
  ExamPicker,
  ResourceState,
  TextArea,
  useAdminList,
} from '../../components/admin/AdminUI';
import { formError, subjects } from '../../utils/format';
import { questionBody, questionSchema } from '../../utils/admin';
import { useToasts } from '../../store/toasts';

export function AdminQuestions() {
  const list = useAdminList('/admin/questions', {
    search: '',
    exam_id: '',
    subject: '',
    difficulty: '',
  });
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState(list.values.search);
  const [target, setTarget] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const suffix = list.values.exam_id ? `?exam_id=${encodeURIComponent(list.values.exam_id)}` : '';
  async function remove() {
    setBusy(true);
    setError(null);
    try {
      await api('DELETE', `/admin/questions/${target.id}`, {});
      setTarget(null);
      list.reload();
      useToasts.getState().add('Question removed. Existing attempt snapshots are preserved.');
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
        title="Question library"
        action={
          <div className="flex flex-wrap gap-2">
            <Link className="btn btn-outline" to={`/admin/questions/import${suffix}`}>
              Import CSV
            </Link>
            <Link className="btn btn-primary" to={`/admin/questions/new${suffix}`}>
              Add question
            </Link>
          </div>
        }
      >
        Author clear questions, distinct options, and useful explanations.
      </PageTitle>
      <form
        className="filter-row"
        onSubmit={(event) => {
          event.preventDefault();
          list.update({ search: search.trim() });
        }}
      >
        <Field
          label="Question search"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          maxLength={100}
        />
        <ExamPicker value={list.values.exam_id} onChange={(exam_id) => list.update({ exam_id })} />
        <Select
          label="Subject"
          value={list.values.subject}
          onChange={(event) => list.update({ subject: event.target.value })}
        >
          <option value="">All subjects</option>
          {subjects.map((subject) => (
            <option key={subject}>{subject}</option>
          ))}
        </Select>
        <Select
          label="Difficulty"
          value={list.values.difficulty}
          onChange={(event) => list.update({ difficulty: event.target.value })}
        >
          <option value="">All levels</option>
          {['easy', 'medium', 'hard'].map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
        <button className="btn btn-primary">Search</button>
      </form>
      <BankBulkActions
        selected={selected}
        onComplete={() => {
          setSelected([]);
          list.reload();
        }}
      />
      <ResourceState resource={list}>
        {(data) => (
          <>
            {data.items.length ? (
              <div className="panel table-wrap">
                <AdminTable
                  caption="Question bank"
                  selectable
                  selectedIds={selected}
                  onSelectionChange={setSelected}
                >
                  <thead>
                    <tr>
                      <th>Question</th>
                      <th>Subject / level</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((question) => (
                      <tr key={question.id} data-record-id={question.id}>
                        <td>
                          <strong>{question.prompt}</strong>
                          <span className="block muted text-sm">
                            Exam #{question.exam_id} · Position {question.position}
                          </span>
                        </td>
                        <td>
                          {question.subject}
                          <span className="block muted text-sm">{question.difficulty}</span>
                        </td>
                        <td>
                          <Badge tone={question.is_active ? 'teal' : ''}>
                            {question.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td>
                          <div className="table-actions">
                            <Link className="text-link" to={`/admin/questions/${question.id}/edit`}>
                              Edit
                            </Link>
                            <button
                              className="text-link danger-link"
                              onClick={() => {
                                setTarget(question);
                                setError(null);
                              }}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </div>
            ) : (
              <Empty title="No matching questions">
                Add a question, import a CSV, or change your filters.
              </Empty>
            )}
            <Pagination value={data.pagination} onChange={(page) => list.update({ page })} />
          </>
        )}
      </ResourceState>
      <Modal open={!!target} title="Delete question?" onClose={() => !busy && setTarget(null)}>
        <p>
          Remove this question from future attempts? Historical snapshots remain intact. The server
          will reject changes that leave a published exam without a valid question set.
        </p>
        {error && <Failure error={error} />}
        <div className="modal-actions">
          <button className="btn btn-outline" disabled={busy} onClick={() => setTarget(null)}>
            Cancel
          </button>
          <button className="btn btn-danger" disabled={busy} onClick={remove}>
            {busy ? 'Deleting…' : 'Delete question'}
          </button>
        </div>
      </Modal>
    </>
  );
}
export function AdminQuestionEditor() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const examId = params.get('exam_id') || '';
  const resource = useResource(
    (signal) =>
      id ? get(`/admin/questions/${id}`, undefined, signal) : Promise.resolve({ question: null }),
    [id],
  );
  if (resource.loading) return <Loading />;
  if (resource.error) return <Failure error={resource.error} retry={resource.reload} />;
  return <QuestionForm key={id || 'new'} question={resource.data.question} examId={examId} />;
}
function QuestionForm({ question, examId }) {
  const navigate = useNavigate();
  const [uncertain, setUncertain] = useState(false);
  const defaults = question
    ? {
        ...question,
        marks_override: question.marks_override ?? '',
        negative_marks_override: question.negative_marks_override ?? '',
        correct_index: String(question.options.findIndex((option) => option.is_correct)),
      }
    : {
        exam_id: examId,
        subject: 'Accountancy',
        difficulty: 'easy',
        prompt: '',
        explanation: '',
        position: '',
        marks_override: '',
        negative_marks_override: '',
        is_active: true,
        options: Array.from({ length: 4 }, () => ({ text: '' })),
        correct_index: '0',
      };
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(questionSchema), defaultValues: defaults });
  // Registered array children make React Hook Form place group validation at root.
  const optionError = errors.options?.root?.message ?? errors.options?.message;
  async function save(values) {
    try {
      const data = questionBody(values);
      if (question) await api('PUT', `/admin/questions/${question.id}`, data);
      else await post('/admin/questions', data);
      useToasts.getState().add(question ? 'Question updated.' : 'Question created.');
      navigate(`/admin/questions?exam_id=${data.exam_id}`);
    } catch (error) {
      formError(error, setError);
      if (!question && (!error.response || error.status >= 500)) setUncertain(true);
    }
  }
  return (
    <>
      <Link
        className="text-link"
        to={`/admin/questions${question ? `?exam_id=${question.exam_id}` : ''}`}
      >
        Question library
      </Link>
      <PageTitle
        eyebrow={question ? `QUESTION #${question.id}` : 'NEW QUESTION'}
        title={question ? 'Edit question' : 'Add question'}
      >
        Each question has four distinct options and exactly one correct answer.
      </PageTitle>
      <div className="admin-question-workspace">
        <QuestionSidebar
          examId={watch('exam_id')}
          currentId={question?.id}
          onPositionsSaved={(positions) => {
            const current = positions.find((item) => item.id === question?.id);
            if (current) setValue('position', current.position);
          }}
        />
        <div>
          <form noValidate className="admin-form" onSubmit={handleSubmit(save)}>
            {errors.root && <Alert>{errors.root.message}</Alert>}
            {uncertain && (
              <Alert tone="warning">
                Creation could not be confirmed. Check the{' '}
                <Link className="text-link" to={`/admin/questions?exam_id=${watch('exam_id')}`}>
                  question library
                </Link>{' '}
                before adding another copy.
              </Alert>
            )}
            <fieldset disabled={isSubmitting}>
              <div className="admin-editor-grid">
                <section className="panel">
                  <h2>Question and explanation</h2>
                  <ExamPicker
                    all={false}
                    disabled={!!question}
                    value={watch('exam_id')}
                    onChange={(value) =>
                      setValue('exam_id', value, { shouldValidate: true, shouldDirty: true })
                    }
                    error={errors.exam_id}
                  />
                  <div className="form-grid">
                    <Select
                      label="Subject"
                      registration={register('subject')}
                      error={errors.subject}
                    >
                      {subjects.map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </Select>
                    <Select
                      label="Difficulty"
                      registration={register('difficulty')}
                      error={errors.difficulty}
                    >
                      {['easy', 'medium', 'hard'].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </Select>
                  </div>
                  <RichTextField
                    value={watch('prompt')}
                    onValueChange={(value) =>
                      setValue('prompt', value, { shouldDirty: true, shouldValidate: true })
                    }
                    label="Question text"
                    registration={register('prompt')}
                    error={errors.prompt}
                    rows={5}
                    maxLength={10000}
                  />
                  <TextArea
                    label="Explanation after submission"
                    registration={register('explanation')}
                    error={errors.explanation}
                    rows={4}
                    maxLength={10000}
                  />
                  <div className="form-grid">
                    <Field
                      label="Marks override"
                      registration={register('marks_override')}
                      error={errors.marks_override}
                      inputMode="decimal"
                      hint="Blank uses the exam default."
                    />
                    <Field
                      label="Negative marks override"
                      registration={register('negative_marks_override')}
                      error={errors.negative_marks_override}
                      inputMode="decimal"
                      hint="Blank uses the exam default. Effective penalties cannot exceed marks."
                    />
                  </div>
                  <Field
                    label="Question position"
                    type="number"
                    min="1"
                    max="65535"
                    registration={register('position')}
                    error={errors.position}
                    hint="Leave blank to append a new question."
                  />
                  <Check label="Active question" registration={register('is_active')} />
                </section>
                <section className="panel">
                  <h2>Answer options</h2>
                  <p className="muted text-sm mb-5 mt-2">
                    Select the correct answer. Students only see the answer key after finalization.
                  </p>
                  {optionError && <Alert>{optionError}</Alert>}
                  <fieldset>
                    <legend className="sr-only">Select exactly one correct option</legend>
                    {['A', 'B', 'C', 'D'].map((letter, index) => (
                      <div className="option-editor" key={letter}>
                        <Field
                          label={`Option ${letter}`}
                          registration={register(`options.${index}.text`)}
                          error={errors.options?.[index]?.text}
                          maxLength={1000}
                        />
                        <label className="check-field">
                          <input
                            type="radio"
                            value={String(index)}
                            {...register('correct_index')}
                          />
                          <span>Correct answer {letter}</span>
                        </label>
                      </div>
                    ))}
                  </fieldset>
                  {errors.correct_index && (
                    <p className="field-error">{errors.correct_index.message}</p>
                  )}
                  <Alert tone="info">
                    Editing a question affects future attempts. Existing attempts continue to use
                    their immutable snapshot.
                  </Alert>
                </section>
              </div>
              <div className="form-actions">
                <Link className="btn btn-outline" to="/admin/questions">
                  Cancel
                </Link>
                <button className="btn btn-primary" disabled={isSubmitting || uncertain}>
                  {isSubmitting ? 'Saving…' : 'Save question'}
                </button>
              </div>
            </fieldset>
          </form>
          <LiveQuestionPreview values={watch()} />
        </div>
      </div>
    </>
  );
}
