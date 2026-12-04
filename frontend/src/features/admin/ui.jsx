import { Children, isValidElement } from 'react';
import { AlertCircle } from 'lucide-react';
import {
  Badge as Chip,
  Button,
  Checkbox,
  Dialog,
  Input,
  LoadingSkeleton,
  Select as NativeSelect,
  Textarea,
} from '../../components/ui/index.js';
import { EmptyState, ErrorState } from '../../components/shared/Patterns';
import { Pagination as Pages, DataTable } from '../../components/shared/DataTable';
import { useLocation } from 'react-router-dom';
export { Button, Textarea };
export function PageTitle({ eyebrow, title, children, action }) {
  return (
    <header className="admin-page-heading">
      <div>
        <span className="portal-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {children && <p>{children}</p>}
      </div>
      {action}
    </header>
  );
}
export function Field({ registration, ...props }) {
  return <Input {...registration} {...props} />;
}
export function Select({ registration, ...props }) {
  return <NativeSelect {...registration} {...props} />;
}
export function Check({ registration, ...props }) {
  return <Checkbox {...registration} {...props} />;
}
export function TextArea({ registration, ...props }) {
  return <Textarea {...registration} {...props} />;
}
export function Alert({ tone = 'danger', children, action }) {
  return (
    <div
      role={tone === 'info' || tone === 'success' ? 'status' : 'alert'}
      className={`admin-callout ui-tone-${tone === 'info' ? 'primary' : tone === 'error' ? 'danger' : tone}`}
    >
      <AlertCircle size={19} />
      <div>{children}</div>
      {action}
    </div>
  );
}
export function Loading({ text = 'Loading workspace data…' }) {
  return (
    <div className="ui-card">
      <LoadingSkeleton rows={4} label={text} />
    </div>
  );
}
export function Failure({ error, retry }) {
  return <ErrorState error={error} onRetry={retry} />;
}
export function Empty({ title, children }) {
  return <EmptyState title={title} description={children} />;
}
export function Badge({ tone, children }) {
  return (
    <Chip tone={{ teal: 'success', amber: 'warning', red: 'danger' }[tone] || tone || 'neutral'}>
      {children}
    </Chip>
  );
}
export function Modal({ open, onClose, title, children }) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value) onClose?.();
      }}
      title={title}
      className="admin-dialog-content"
      description="Review the details before confirming this action."
    >
      {children}
    </Dialog>
  );
}
export function Pagination({ value, onChange }) {
  return value ? (
    <Pages
      page={value.page}
      pageSize={value.per_page}
      total={value.total}
      onPageChange={onChange}
    />
  ) : null;
}
export function textContent(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textContent).join(' ');
  return isValidElement(node) ? textContent(node.props.children) : '';
}
export function AdminTable({
  children,
  columnKeys,
  sort,
  onSort,
  caption = 'Workspace records',
  selectable = false,
  selectedIds = [],
  onSelectionChange,
}) {
  const location = useLocation();
  const blocks = Children.toArray(children);
  const head = blocks.find((node) => node.type === 'thead');
  const body = blocks.find((node) => node.type === 'tbody');
  const headers = Children.toArray(Children.toArray(head?.props.children)[0]?.props.children);
  const source = Children.toArray(body?.props.children).filter((node) => node.type === 'tr');
  const rows = source.map((row, index) => {
    const cells = Children.toArray(row.props.children);
    return {
      id: row.props['data-record-id'] ?? row.key ?? index,
      cells,
      onOpen: row.props.onClick,
      ...Object.fromEntries(
        cells.map((cell, i) => [columnKeys?.[i] || `c${i}`, textContent(cell.props.children)]),
      ),
    };
  });
  const columns = headers.map((header, index) => ({
    key: columnKeys?.[index] || `c${index}`,
    label: textContent(header.props.children) || 'Actions',
    sortable: onSort
      ? ['student_name', 'exam_title', 'submitted_at', 'score', 'percentage'].includes(
          columnKeys?.[index],
        )
      : !['Actions', 'Review', 'Correct option'].includes(textContent(header.props.children)),
    render: (row) => row.cells[index]?.props.children,
  }));
  return (
    <div className="admin-shared-table">
      <p className="admin-table-scope">
        {onSort ? 'Sorting applies across matching results.' : 'Sorting applies to this page.'}
      </p>
      <DataTable
        caption={caption}
        columns={columns}
        rows={rows}
        pageSize={Math.max(1, rows.length)}
        preferenceKey={`admin.${location.pathname}.${caption}.${headers.map((header) => textContent(header.props.children)).join('|')}`}
        sort={sort}
        onSort={onSort}
        onRowClick={rows.some((row) => row.onOpen) ? (row) => row.onOpen?.() : undefined}
        hidePagination
        selectable={selectable}
        selectedIds={selectedIds}
        onSelectionChange={onSelectionChange}
      />
    </div>
  );
}
