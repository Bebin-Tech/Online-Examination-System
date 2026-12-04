import { FileDropzone } from '../../components/shared/Patterns';
import { Select } from '../../features/admin/ui';
import { canonicalCsv, csvColumns, parseCsv, readFileText } from '../../features/admin/csv';
import { AdminTable } from '../../features/admin/ui';
import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { client } from '../../api/client';
import { Alert, Empty, Failure, Modal, PageTitle } from '../../features/admin/ui';
import { ExamPicker } from '../../components/admin/AdminUI';
import { csvTemplate, downloadBlob } from '../../utils/admin';
import { useToasts } from '../../store/toasts';

export function AdminImport() {
  const fileRead = useRef(0);

  const [params] = useSearchParams();
  const [exam, setExam] = useState(params.get('exam_id') || '');
  const [file, setFile] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [mapping, setMapping] = useState({});
  const [imported, setImported] = useState(null);
  async function chooseFile(value) {
    const version = ++fileRead.current;
    setFile(value);
    setParsed(null);
    resetPreview();
    setImported(null);
    if (!value) return;
    try {
      const data = parseCsv(await readFileText(value));
      if (version !== fileRead.current) return;
      setParsed(data);
      setMapping(
        Object.fromEntries(
          csvColumns.map((column) => [
            column,
            data.headers.indexOf(column) >= 0 ? String(data.headers.indexOf(column)) : '',
          ]),
        ),
      );
    } catch (error) {
      if (version === fileRead.current) setError(error);
    }
  }
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  function resetPreview() {
    setPreview(null);
    setError(null);
    setUncertain(false);
  }
  async function upload(mode) {
    if (!exam || !file || file.size > 2097152) {
      setError(new Error('Choose an examination and a CSV file up to 2 MB.'));
      return;
    }
    setBusy(true);
    setError(null);
    const data = new FormData();
    data.append('exam_id', exam);
    data.append('mode', mode);
    try {
      data.append(
        'file',
        new File([canonicalCsv(parsed, mapping)], file.name, { type: 'text/csv;charset=utf-8' }),
      );
      const response = await client.post('/admin/questions/import-csv', data, {
        headers: { 'Content-Type': undefined },
        timeout: 30000,
      });
      if (mode === 'preview') setPreview(response.data.data);
      else {
        setPreview(null);
        setFile(null);
        setParsed(null);
        setImported(response.data.data.imported);
        useToasts.getState().add(`${response.data.data.imported} questions imported.`);
        setUncertain(false);
      }
    } catch (err) {
      if (err.response?.data?.data?.rows)
        setPreview({ ...err.response.data.data, errors: err.fields.rows || [] });
      setError(err);
      // Import is atomic but not idempotent. A lost commit response must never invite a blind retry.
      if (mode === 'commit' && (!err.response || err.status >= 500)) {
        setUncertain(true);
        setPreview(null);
      }
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }
  return (
    <>
      <Link className="text-link" to="/admin/questions">
        Question library
      </Link>
      <PageTitle eyebrow="BULK AUTHORING" title="Import questions from CSV">
        Preview validates the complete file. Questions are imported only after confirmation.
      </PageTitle>
      {imported !== null && (
        <Alert tone="success">
          {imported} questions imported.{' '}
          <Link to={`/admin/questions?exam_id=${exam}`}>Review the question bank</Link>.
        </Alert>
      )}
      <section className="panel">
        <div className="section-title">
          <h2>Choose a file</h2>
          <button
            className="btn btn-outline"
            onClick={() =>
              downloadBlob(
                new Blob([csvTemplate], { type: 'text/csv;charset=utf-8' }),
                'commerce-questions-template.csv',
              )
            }
          >
            Download template
          </button>
        </div>
        <div className="form-grid">
          <ExamPicker
            value={exam}
            all={false}
            disabled={busy}
            onChange={(value) => {
              setExam(value);
              resetPreview();
            }}
          />
          <FileDropzone label="CSV file" file={file} disabled={busy} onFileChange={chooseFile} />
        </div>
        <p className="muted text-sm mb-5">
          Columns: subject, difficulty, question, option_a, option_b, option_c, option_d,
          correct_option, explanation, marks, negative_marks. Use A–D for the correct option and
          quote cells containing commas or line breaks.
        </p>
        {parsed && (
          <section className="admin-csv-mapping">
            <h2>Map your columns</h2>
            <p className="ui-description">
              {parsed.rows.length} rows detected. Required fields must each use a different source
              column.
            </p>
            <div className="form-grid">
              {csvColumns.map((column, index) => (
                <Select
                  key={column}
                  label={`${column}${index < 8 ? ' (required)' : ''}`}
                  disabled={busy}
                  value={mapping[column] || ''}
                  onChange={(event) => {
                    setMapping({ ...mapping, [column]: event.target.value });
                    resetPreview();
                  }}
                >
                  <option value="">{index < 8 ? 'Choose source column' : 'Leave blank'}</option>
                  {parsed.headers.map((header, position) => (
                    <option key={position} value={String(position)}>
                      {header || 'Unnamed column'} · {position + 1}
                    </option>
                  ))}
                </Select>
              ))}
            </div>
          </section>
        )}
        {error && <Failure error={error} />}
        {uncertain && (
          <Alert tone="warning">
            The import response could not be confirmed. Check the{' '}
            <Link className="text-link" to={`/admin/questions?exam_id=${exam}`}>
              question library
            </Link>{' '}
            and audit history before uploading again; repeating the file can create duplicate
            questions.
          </Alert>
        )}
        <button
          className="btn btn-primary"
          disabled={busy || !file || !parsed || !exam || uncertain}
          onClick={() => upload('preview')}
        >
          {busy ? 'Processing…' : 'Validate and preview'}
        </button>
      </section>
      {preview && (
        <section className="panel mt-6">
          <div className="section-title">
            <h2>Preview · {preview.row_count} rows</h2>
            {preview.valid && (
              <button className="btn btn-primary" disabled={busy} onClick={() => setConfirm(true)}>
                Import validated questions
              </button>
            )}
          </div>
          {!preview.valid && (
            <Alert>
              Validation failed. Nothing was imported. Fix the following rows and choose the
              corrected file.
            </Alert>
          )}
          {preview.errors?.length > 0 && (
            <div className="import-errors" role="region" aria-label="CSV validation errors">
              <ul>
                {preview.errors.map((row, index) => (
                  <li key={index}>
                    <strong>CSV row {row.row}:</strong>{' '}
                    {Object.entries(row.errors)
                      .map(([field, messages]) => `${field}: ${messages.join(' ')}`)
                      .join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.rows?.length ? (
            <div className="table-wrap">
              <AdminTable>
                <thead>
                  <tr>
                    <th>CSV row</th>
                    <th>Question</th>
                    <th>Subject / level</th>
                    <th>Correct option</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map(({ row, question }) => (
                    <tr key={row}>
                      <td>{row}</td>
                      <td>{question.prompt}</td>
                      <td>
                        {question.subject}
                        <span className="block muted text-sm">{question.difficulty}</span>
                      </td>
                      <td>{question.options.find((option) => option.is_correct)?.text}</td>
                    </tr>
                  ))}
                </tbody>
              </AdminTable>
            </div>
          ) : (
            <Empty title="No valid rows">Correct the file and preview it again.</Empty>
          )}
        </section>
      )}
      <Modal
        open={confirm}
        title="Import these questions?"
        onClose={() => !busy && setConfirm(false)}
      >
        <p>
          Add {preview?.row_count} questions to examination #{exam}? The server revalidates every
          row against current exam settings before committing the complete import.
        </p>
        <div className="modal-actions">
          <button className="btn btn-outline" disabled={busy} onClick={() => setConfirm(false)}>
            Keep reviewing
          </button>
          <button className="btn btn-primary" disabled={busy} onClick={() => upload('commit')}>
            {busy ? 'Importing…' : 'Confirm import'}
          </button>
        </div>
      </Modal>
    </>
  );
}
