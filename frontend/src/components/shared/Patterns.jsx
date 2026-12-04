import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronRight,
  FileSpreadsheet,
  Search,
  UploadCloud,
  X,
} from 'lucide-react';
import { Button, Input } from '../ui/Primitives';
import { cn } from '../../lib/utils';

export function SearchBar({
  value,
  onChange,
  onSearch,
  label = 'Search',
  placeholder = 'Search examinations…',
  className,
}) {
  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch?.(value);
      }}
      className={cn('ui-search', className)}
    >
      <Search size={18} aria-hidden="true" />
      <Input
        label={label}
        fieldClassName="ui-search-field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
      />
      {value && (
        <Button variant="ghost" size="icon" aria-label="Clear search" onClick={() => onChange('')}>
          <X size={16} />
        </Button>
      )}
      {onSearch && (
        <Button variant="secondary" type="submit" size="sm">
          Search
        </Button>
      )}
    </form>
  );
}
export function FilterBar({ children, onReset, count, className }) {
  return (
    <div className={cn('ui-filter-bar', className)} role="group" aria-label="Filters">
      <div className="ui-filter-controls">{children}</div>
      <div className="ui-filter-meta">
        {count !== undefined && <span>{count} results</span>}
        {onReset && (
          <Button size="sm" variant="ghost" onClick={onReset}>
            Reset filters
          </Button>
        )}
      </div>
    </div>
  );
}
export function EmptyState({
  title = 'A fresh start',
  description = 'Your content will appear here when it is ready.',
  action,
  icon: Icon = BookOpen,
}) {
  return (
    <div className="ui-empty">
      <div className="ui-empty-art" aria-hidden="true">
        <span />
        <Icon size={32} strokeWidth={1.5} />
        <span />
      </div>
      <h3>{title}</h3>
      <p>{description}</p>
      {action && <div>{action}</div>}
    </div>
  );
}
export function ErrorState({
  title = 'We couldn’t load this content',
  error,
  onRetry,
  retrying = false,
}) {
  return (
    <div className="ui-error" role="alert">
      <AlertCircle size={28} aria-hidden="true" />
      <div>
        <h3>{title}</h3>
        <p>
          {error?.message ||
            'Check your connection and try again. Your saved work stays on the server.'}
        </p>
      </div>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry} loading={retrying}>
          Try again
        </Button>
      )}
    </div>
  );
}
export function Breadcrumbs({ items }) {
  return (
    <nav aria-label="Breadcrumb">
      <ol className="ui-breadcrumbs">
        {items.map((item, index) => (
          <li key={item.href || item.label}>
            {index > 0 && <ChevronRight size={14} aria-hidden="true" />}
            {item.href && index < items.length - 1 ? (
              <Link to={item.href}>{item.label}</Link>
            ) : (
              <span aria-current="page">{item.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
export function FileDropzone({
  file,
  onFileChange,
  maxBytes = 2 * 1024 * 1024,
  disabled = false,
  error: externalError,
  label = 'Upload question CSV',
}) {
  const id = useId();
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const limitLabel =
    maxBytes >= 1024 * 1024
      ? `${Math.round((maxBytes / 1024 / 1024) * 10) / 10} MB`
      : maxBytes >= 1024
        ? `${Math.round(maxBytes / 1024)} KB`
        : `${maxBytes} bytes`;
  function choose(files) {
    setDragging(false);
    if (disabled || !files?.length) return;
    if (files.length !== 1) {
      setError('Choose one CSV file at a time.');
      return;
    }
    const selected = files[0];
    if (!/\.csv$/i.test(selected.name)) {
      setError('Choose a file with a .csv extension.');
      return;
    }
    if (!selected.size) {
      setError('This file is empty. Choose a CSV with questions.');
      return;
    }
    if (selected.size > maxBytes) {
      setError(`The CSV must be ${limitLabel} or smaller.`);
      return;
    }
    setError('');
    onFileChange(selected);
  }
  const message = externalError?.message || externalError || error;
  return (
    <div className="ui-dropzone-field">
      <input
        ref={input}
        id={id}
        type="file"
        accept=".csv,text/csv"
        disabled={disabled}
        className="sr-only"
        aria-label={label}
        aria-invalid={!!message}
        aria-describedby={`${id}-help`}
        onChange={(event) => choose(event.target.files)}
      />
      <label
        htmlFor={id}
        className={cn('ui-dropzone', dragging && 'ui-dropzone-active', disabled && 'ui-disabled')}
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          choose(event.dataTransfer.files);
        }}
      >
        <span className="ui-upload-icon">
          <UploadCloud size={24} aria-hidden="true" />
        </span>
        <strong>{label}</strong>
        <span>
          <b>Choose a file</b> or drop it here
        </span>
        <small>UTF-8 CSV · up to {limitLabel} · one file</small>
      </label>
      {file && (
        <div className="ui-file">
          <FileSpreadsheet size={20} aria-hidden="true" />
          <div>
            <strong>{file.name}</strong>
            <span>{Math.ceil(file.size / 1024)} KB</span>
          </div>
          <Check size={16} aria-label="File selected" />
          <Button
            variant="ghost"
            size="icon"
            disabled={disabled}
            aria-label="Remove selected file"
            onClick={() => {
              onFileChange(null);
              setError('');
              if (input.current) input.current.value = '';
            }}
          >
            <X size={16} />
          </Button>
        </div>
      )}
      <p
        id={`${id}-help`}
        role={message ? 'alert' : undefined}
        className={message ? 'ui-field-error' : 'ui-hint'}
      >
        {message || 'Selecting a file does not import it. Preview and confirm before committing.'}
      </p>
    </div>
  );
}
