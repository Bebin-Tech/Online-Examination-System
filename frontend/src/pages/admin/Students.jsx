import { StudentDetailDrawer } from './Insights';
import { AdminTable } from '../../features/admin/ui';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import {
  Alert,
  Badge,
  Empty,
  Failure,
  Field,
  Modal,
  PageTitle,
  Pagination,
  Select,
} from '../../features/admin/ui';
import { ResourceState, TextArea, useAdminList } from '../../components/admin/AdminUI';
import { date } from '../../utils/format';
import { useToasts } from '../../store/toasts';

export function AdminStudents() {
  const list = useAdminList('/admin/students', { search: '', is_active: '' });
  const [search, setSearch] = useState(list.values.search);
  const [detail, setDetail] = useState(null);
  const [target, setTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function change(event) {
    event.preventDefault();
    if (!reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api('PATCH', `/admin/students/${target.id}`, {
        is_active: !target.is_active,
        reason: reason.trim(),
      });
      setTarget(null);
      list.reload();
      useToasts.getState().add('Student access updated.');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageTitle eyebrow="ADMINISTRATION · PEOPLE" title="Student management">
        Find Students, review their results, and manage account access.
      </PageTitle>
      <form
        className="filter-row"
        onSubmit={(event) => {
          event.preventDefault();
          list.update({ search: search.trim() });
        }}
      >
        <Field
          label="Student name or email"
          type="search"
          maxLength={100}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Select
          label="Account status"
          value={list.values.is_active}
          onChange={(event) => list.update({ is_active: event.target.value })}
        >
          <option value="">All Students</option>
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
                <AdminTable caption="Student directory">
                  <thead>
                    <tr>
                      <th>Student</th>
                      <th>Joined</th>
                      <th>Access</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((student) => (
                      <tr key={student.id} onClick={() => setDetail(student)}>
                        <td>
                          <strong>{student.name}</strong>
                          <span className="block muted text-sm">
                            {student.email} · #{student.id}
                          </span>
                        </td>
                        <td>{date(student.created_at)}</td>
                        <td>
                          <Badge tone={student.is_active ? 'teal' : ''}>
                            {student.is_active ? 'Active' : 'Inactive'}
                          </Badge>
                        </td>
                        <td>
                          <div className="table-actions">
                            <Link
                              className="text-link"
                              to={`/admin/results?student_id=${student.id}`}
                            >
                              Results
                            </Link>
                            <button
                              className={`text-link ${student.is_active ? 'danger-link' : ''}`}
                              onClick={() => {
                                setTarget(student);
                                setReason('');
                                setError(null);
                              }}
                            >
                              {student.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </AdminTable>
              </div>
            ) : (
              <Empty title="No matching Students">
                Try another search or account-status filter.
              </Empty>
            )}
            <Pagination value={data.pagination} onChange={(page) => list.update({ page })} />
          </>
        )}
      </ResourceState>
      <StudentDetailDrawer student={detail} onClose={() => setDetail(null)} />
      <Modal
        open={!!target}
        title={target?.is_active ? 'Deactivate Student?' : 'Activate Student?'}
        onClose={() => !busy && setTarget(null)}
      >
        <form onSubmit={change}>
          <p>
            Change access for {target?.name} ({target?.email})?
          </p>
          {target?.is_active && (
            <Alert tone="warning">
              Deactivation immediately revokes sign-in sessions and reset links. Saved attempts and
              historical results remain; active exam timers continue.
            </Alert>
          )}
          <TextArea
            label="Reason for access change"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            maxLength={500}
            rows={3}
            required
            hint="Required for the audit record. Maximum 500 characters."
          />
          {error && <Failure error={error} />}
          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => setTarget(null)}
            >
              Cancel
            </button>
            <button
              className={`btn ${target?.is_active ? 'btn-danger' : 'btn-primary'}`}
              disabled={busy || !reason.trim()}
            >
              {busy ? 'Updating…' : 'Confirm access change'}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
