import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { client } from '../../api/client';
import { Alert, Empty, Failure, Modal, PageTitle } from '../../components/UI';
import { ExamPicker } from '../../components/admin/AdminUI';
import { csvTemplate, downloadBlob } from '../../utils/admin';
import { useToasts } from '../../store/toasts';

export function AdminImport() {
  const inputRef = useRef(null);
  const [params] = useSearchParams();
  const [exam, setExam] = useState(params.get('exam_id') || '');
  const [file, setFile] = useState(null);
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
    data.append('file', file);
    try {
      const response = await client.post('/admin/questions/import-csv', data, {
        headers: { 'Content-Type': undefined },
        timeout: 30000,
      });
      if (mode === 'preview') setPreview(response.data.data);
      else {
        setPreview(null);
        setFile(null);
        if (inputRef.current) inputRef.current.value = '';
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
          <div className="field">
            <label htmlFor="csv-upload">CSV file</label>
            <input
              id="csv-upload"
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              disabled={busy}
              onChange={(event) => {
                setFile(event.target.files?.[0] || null);
                resetPreview();
              }}
            />
            <p className="hint">
              UTF-8, maximum 2 MB / 500 questions. Exact template column order is required. Blank
              marks use exam defaults.
            </p>
          </div>
        </div>
        <p className="muted text-sm mb-5">
          Columns: subject, difficulty, question, option_a, option_b, option_c, option_d,
          correct_option, explanation, marks, negative_marks. Use A–D for the correct option and
          quote cells containing commas or line breaks.
        </p>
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
          disabled={busy || !file || !exam || uncertain}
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
              <table className="data-table">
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
              </table>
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
