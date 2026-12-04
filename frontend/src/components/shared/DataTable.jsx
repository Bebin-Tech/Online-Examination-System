import { useId, useState } from 'react';
import { DropdownMenu } from 'radix-ui';
import { ArrowDown, ArrowUp, ArrowUpDown, Check, Columns3 } from 'lucide-react';
import { Button, Checkbox } from '../ui/Primitives';
import { EmptyState } from './Patterns';
import { usePreference } from '../../hooks/usePreference';
import { cn, clamp } from '../../lib/utils';

export function Pagination({ page, pageSize = 10, total, onPageChange, label = 'Table pages' }) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const current = clamp(page, 1, totalPages);
  const first = total ? (current - 1) * pageSize + 1 : 0;
  const last = Math.min(current * pageSize, total);
  return (
    <nav className="ui-pagination" aria-label={label}>
      <p>
        {first}–{last} of {total} <span className="sr-only">results</span>
      </p>
      <div>
        <Button
          variant="secondary"
          size="sm"
          disabled={current === 1}
          onClick={() => onPageChange(current - 1)}
        >
          Previous
        </Button>
        <span aria-live="polite">
          Page {current} of {totalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={current === totalPages}
          onClick={() => onPageChange(current + 1)}
        >
          Next
        </Button>
      </div>
    </nav>
  );
}
export function DataTable({
  columns,
  rows,
  caption,
  rowKey = 'id',
  pageSize = 5,
  pagination,
  onPageChange,
  sort: controlledSort,
  onSort,
  onRowClick,
  rowActions,
  preferenceKey = 'table',
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  emptyTitle = 'No results yet',
  emptyDescription,
  toolbar,
  hidePagination = false,
}) {
  const instanceId = useId();
  const [localPage, setLocalPage] = useState(1);
  const [localSort, setLocalSort] = useState({ key: '', direction: 'asc' });
  const [savedHidden, setHidden] = usePreference(
    `${preferenceKey}.hidden`,
    [],
    (value) => Array.isArray(value) && value.every((key) => typeof key === 'string'),
  );
  const knownHidden = savedHidden.filter((key) => columns.some((column) => column.key === key));
  // Stale preferences must never leave a replacement table with no readable columns.
  const hidden = knownHidden.length >= columns.length ? [] : knownHidden;
  const sort = controlledSort || localSort;
  const visible = columns.filter((column) => !hidden.includes(column.key));
  const ordered =
    onSort || !sort.key
      ? rows
      : [...rows].sort((left, right) => {
          const a = left[sort.key];
          const b = right[sort.key];
          const result =
            typeof a === 'number' && typeof b === 'number'
              ? a - b
              : String(a ?? '').localeCompare(String(b ?? ''), undefined, { numeric: true });
          return sort.direction === 'asc' ? result : -result;
        });
  const total = pagination?.total ?? ordered.length;
  const size = pagination?.pageSize ?? pageSize;
  const page = clamp(pagination?.page ?? localPage, 1, Math.max(1, Math.ceil(total / size)));
  const display = pagination ? ordered : ordered.slice((page - 1) * size, page * size);
  const selected = new Set(selectedIds);
  const selectedOnPage = display.filter((row) => selected.has(row[rowKey])).length;
  const changePage = (next) => {
    setLocalPage(next);
    onPageChange?.(next);
  };
  function togglePage(checked) {
    const next = new Set(selectedIds);
    display.forEach((row) => (checked ? next.add(row[rowKey]) : next.delete(row[rowKey])));
    onSelectionChange?.([...next]);
  }
  function sortColumn(key) {
    const next = { key, direction: sort.key === key && sort.direction === 'asc' ? 'desc' : 'asc' };
    setLocalSort(next);
    setLocalPage(1);
    onSort?.(next);
  }
  return (
    <section className="ui-table-shell" aria-label={caption}>
      <div className="ui-table-toolbar">
        <div>
          {toolbar || (
            <span>
              {total} records{selectable && ` · ${selectedIds.length} selected`}
            </span>
          )}
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <Button variant="secondary" size="sm">
              <Columns3 size={16} aria-hidden="true" />
              Columns
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={8}
              className="cep ui-menu"
              aria-label="Visible columns"
            >
              <DropdownMenu.Label className="ui-menu-label">Visible columns</DropdownMenu.Label>
              {columns.map((column) => (
                <DropdownMenu.CheckboxItem
                  className="ui-menu-item"
                  key={column.key}
                  checked={!hidden.includes(column.key)}
                  disabled={!hidden.includes(column.key) && visible.length === 1}
                  onSelect={(event) => event.preventDefault()}
                  onCheckedChange={(checked) =>
                    setHidden((keys) =>
                      checked ? keys.filter((key) => key !== column.key) : [...keys, column.key],
                    )
                  }
                >
                  <span className="ui-menu-check">
                    <DropdownMenu.ItemIndicator>
                      <Check size={14} />
                    </DropdownMenu.ItemIndicator>
                  </span>
                  {column.label}
                </DropdownMenu.CheckboxItem>
              ))}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
      {display.length ? (
        <div
          className="ui-table-scroll"
          tabIndex={0}
          role="region"
          aria-label={`${caption} scrollable table`}
        >
          <table className="ui-table">
            <caption className="sr-only">{caption}</caption>
            <thead>
              <tr>
                {selectable && (
                  <th scope="col">
                    <Checkbox
                      label={<span className="sr-only">Select this page</span>}
                      checked={selectedOnPage === display.length}
                      indeterminate={selectedOnPage > 0 && selectedOnPage < display.length}
                      onChange={(event) => togglePage(event.target.checked)}
                    />
                  </th>
                )}
                {visible.map((column) => (
                  <th
                    scope="col"
                    key={column.key}
                    aria-sort={
                      sort.key === column.key
                        ? sort.direction === 'asc'
                          ? 'ascending'
                          : 'descending'
                        : undefined
                    }
                  >
                    {column.sortable ? (
                      <button type="button" onClick={() => sortColumn(column.key)}>
                        {column.label}
                        {sort.key !== column.key ? (
                          <ArrowUpDown size={13} aria-hidden="true" />
                        ) : sort.direction === 'asc' ? (
                          <ArrowUp size={13} aria-hidden="true" />
                        ) : (
                          <ArrowDown size={13} aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                ))}
                {rowActions && (
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {display.map((row) => (
                <tr
                  key={row[rowKey]}
                  className={cn(onRowClick && 'ui-row-clickable')}
                  onClick={
                    onRowClick
                      ? (event) => {
                          if (!event.target.closest('button, a, input, label, select'))
                            onRowClick(row);
                        }
                      : undefined
                  }
                >
                  {selectable && (
                    <td>
                      <Checkbox
                        label={<span className="sr-only">Select row {row[rowKey]}</span>}
                        checked={selected.has(row[rowKey])}
                        onChange={(event) => {
                          const next = new Set(selected);
                          if (event.target.checked) next.add(row[rowKey]);
                          else next.delete(row[rowKey]);
                          onSelectionChange?.([...next]);
                        }}
                      />
                    </td>
                  )}
                  {visible.map((column, index) => (
                    <td key={column.key} data-label={column.label}>
                      {index === 0 && onRowClick ? (
                        <button
                          type="button"
                          className="ui-row-open"
                          onClick={() => onRowClick(row)}
                          aria-describedby={`${instanceId}-row-hint`}
                        >
                          {column.render ? column.render(row) : row[column.key]}
                        </button>
                      ) : column.render ? (
                        column.render(row)
                      ) : (
                        (row[column.key] ?? '—')
                      )}
                    </td>
                  ))}
                  {rowActions && <td>{rowActions(row)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          {onRowClick && (
            <span className="sr-only" id={`${instanceId}-row-hint`}>
              Open record details
            </span>
          )}
        </div>
      ) : (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      )}
      {!hidePagination && (
        <Pagination page={page} pageSize={size} total={total} onPageChange={changePage} />
      )}
    </section>
  );
}
export const Table = DataTable;
