import { useId, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { get } from '../../api/client';
import { useResource } from '../../hooks/useResource';
import { Alert, Loading, Failure, Select } from '../UI';
import { nonempty } from '../../utils/admin';

export function TextArea({ label, registration, error, hint, ...props }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea
        id={id}
        {...registration}
        {...props}
        aria-invalid={!!error}
        aria-describedby={error || hint ? `${id}-help` : undefined}
      />
      {(error || hint) && (
        <p id={`${id}-help`} className={error ? 'field-error' : 'hint'}>
          {error?.message || hint}
        </p>
      )}
    </div>
  );
}
export function Check({ label, registration, ...props }) {
  return (
    <label className="check-field">
      <input type="checkbox" {...registration} {...props} />
      <span>{label}</span>
    </label>
  );
}
export function useAdminList(endpoint, initial = {}, perPage = 10) {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(
    Object.keys(initial).map((key) => [key, params.get(key) ?? initial[key]]),
  );
  const page = Math.max(1, Number(params.get('page')) || 1);
  const query = { ...nonempty(values), page, per_page: perPage };
  const key = JSON.stringify(query);
  const resource = useResource((signal) => get(endpoint, query, signal), [endpoint, key]);
  function update(patch) {
    const next = new URLSearchParams(params);
    next.delete('page');
    Object.entries(patch).forEach(([key, value]) =>
      value === '' || value == null ? next.delete(key) : next.set(key, String(value)),
    );
    setParams(next);
  }
  return { ...resource, values, query, update };
}
export function ResourceState({ resource, children }) {
  return resource.loading ? (
    <Loading />
  ) : resource.error ? (
    <Failure error={resource.error} retry={resource.reload} />
  ) : (
    children(resource.data)
  );
}
export function ExamPicker({
  value,
  onChange,
  label = 'Examination',
  all = true,
  error,
  disabled = false,
}) {
  // A searchable paginated picker avoids silently truncating large exam catalogs.
  return (
    <ExamPickerInner
      value={value}
      onChange={onChange}
      label={label}
      all={all}
      error={error}
      disabled={disabled}
    />
  );
}
import { Field, Pagination } from '../UI';
function ExamPickerInner({ value, onChange, label, all, error, disabled }) {
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [page, setPage] = useState(1);
  const resource = useResource(
    (signal) => get('/admin/exams', nonempty({ page, per_page: 20, search }), signal),
    [search, page],
  );
  return (
    <div className="exam-picker">
      <Select
        label={label}
        value={value}
        disabled={disabled || resource.loading}
        onChange={(event) => onChange(event.target.value)}
      >
        {all ? (
          <option value="">All examinations</option>
        ) : (
          <option value="">Choose an examination</option>
        )}
        {value && !resource.data?.items.some((exam) => String(exam.id) === String(value)) && (
          <option value={value}>Selected exam #{value}</option>
        )}
        {resource.data?.items.map((exam) => (
          <option key={exam.id} value={exam.id}>
            {exam.title} (#{exam.id})
          </option>
        ))}
      </Select>
      {!disabled && (
        <details className="picker-search">
          <summary>Find another examination</summary>
          <div className="flex gap-2 items-end">
            <Field
              label="Exam title search"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={100}
            />
            <button
              type="button"
              className="btn btn-outline mb-[19px]"
              onClick={() => {
                setSearch(draft.trim());
                setPage(1);
              }}
            >
              Find
            </button>
          </div>
          {resource.error && <Failure error={resource.error} retry={resource.reload} />}
          <Pagination value={resource.data?.pagination} onChange={setPage} />
        </details>
      )}
      {error && <p className="field-error">{error.message}</p>}
    </div>
  );
}
export function PendingNotice({ pending, reload }) {
  return pending ? (
    <Alert
      tone="info"
      action={
        <button className="text-link" onClick={reload}>
          Refresh report
        </button>
      }
    >
      Some expired attempts are still being finalized. These totals may update shortly.
    </Alert>
  ) : null;
}
