import { useEffect, useId, useRef } from 'react';
import { AlertCircle, BookOpen, CheckCircle2, X, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useToasts } from '../store/toasts';

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="Commerce Campus home">
      <span className="brand-icon">
        <BookOpen size={22} />
      </span>
      <span>
        Commerce<span className="brand-sub">CAMPUS · EXAMINATIONS</span>
      </span>
    </Link>
  );
}
export function Loading({ text = 'Loading your workspace…' }) {
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {text}
    </div>
  );
}
export function Alert({ children, tone = 'error', action }) {
  return (
    <div className={`alert alert-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      <AlertCircle size={19} aria-hidden="true" />
      <div>
        {children}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}
export function Failure({ error, retry }) {
  return (
    <Alert
      action={
        retry && (
          <button className="btn btn-outline" onClick={retry}>
            Try again
          </button>
        )
      }
    >
      {error.message}
      {error.retryAfter > 0 && ` Wait ${error.retryAfter} seconds before retrying.`}
    </Alert>
  );
}
export function Field({ label, error, hint, registration, type = 'text', ...props }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type={type}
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
export function Select({ label, children, registration, error, ...props }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="select-wrap">
        <select
          id={id}
          {...registration}
          {...props}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        >
          {children}
        </select>
        <ChevronDown size={17} aria-hidden="true" />
      </div>
      {error && (
        <p id={`${id}-error`} className="field-error">
          {error.message}
        </p>
      )}
    </div>
  );
}
export function Empty({ title, children }) {
  return (
    <div className="empty">
      <BookOpen size={30} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  );
}
export function PageTitle({ eyebrow, title, children, action }) {
  return (
    <header className="page-title">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {children && <p className="muted mt-2">{children}</p>}
      </div>
      {action}
    </header>
  );
}
export function Badge({ children, tone = '' }) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
export function Pagination({ value, onChange }) {
  if (!value || value.total_pages <= 1) return null;
  return (
    <nav className="pagination" aria-label="Results pages">
      <button
        type="button"
        className="btn btn-outline"
        disabled={value.page <= 1}
        onClick={() => onChange(value.page - 1)}
      >
        Previous
      </button>
      <span>
        Page {value.page} of {value.total_pages}
      </span>
      <button
        type="button"
        className="btn btn-outline"
        disabled={value.page >= value.total_pages}
        onClick={() => onChange(value.page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
export function Modal({ open, title, children, onClose }) {
  const ref = useRef(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose?.();
      }}
    >
      <div className="modal-content">
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </dialog>
  );
}
export function Toasts() {
  const { items, dismiss } = useToasts();
  return (
    <div className="toasts" aria-live="polite">
      {items.map((item) => (
        <div className={`toast ${item.tone}`} key={item.id}>
          <CheckCircle2 size={19} />
          <span>{item.message}</span>
          <button aria-label="Dismiss notification" onClick={() => dismiss(item.id)}>
            <X size={18} />
          </button>
        </div>
      ))}
    </div>
  );
}
