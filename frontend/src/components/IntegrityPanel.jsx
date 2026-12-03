import { Alert } from './UI';

export function IntegrityPanel({ integrity, active }) {
  return (
    <section className="integrity-panel" aria-label="Examination activity">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <div>
          <h2>Examination activity</h2>
          <p className="text-sm muted">
            Recorded focus warnings:{' '}
            <strong>{integrity.loaded ? integrity.warningCount : 'Loading…'}</strong> · Pending
            activity events: {integrity.pending}
          </p>
        </div>
        {active && integrity.supported && !integrity.fullscreen && (
          <button type="button" className="btn btn-outline" onClick={integrity.enterFullscreen}>
            Enter fullscreen
          </button>
        )}
      </div>
      <p className="hint mt-2">
        Leaving the tab or exiting fullscreen is recorded for instructor review. These warnings do
        not change your score automatically. Copy, cut, paste, and right-click are disabled while
        answering.
      </p>
      {!integrity.supported && (
        <p className="hint">
          Fullscreen is unavailable in this browser. You can continue answering.
        </p>
      )}
      {integrity.lastWarning && (
        <p className="integrity-warning" role="status">
          {integrity.lastWarning}
        </p>
      )}
      {integrity.fullscreenError && (
        <p className="integrity-warning" role="status">
          {integrity.fullscreenError}
        </p>
      )}
      {integrity.error && (
        <Alert
          tone="warning"
          action={
            !integrity.stopped && (
              <button
                type="button"
                className="text-link"
                disabled={integrity.syncing}
                onClick={() =>
                  integrity.queue
                    .load()
                    .then(() => integrity.queue.flush())
                    .catch(() => {})
                }
              >
                Retry activity sync
              </button>
            )
          }
        >
          Activity logging could not be confirmed.{' '}
          {integrity.stopped
            ? 'The server is no longer accepting these events.'
            : 'Keep this tab open while pending events retry.'}{' '}
          Your answers use their own save status above.
        </Alert>
      )}
      {(integrity.storageError || integrity.full) && (
        <Alert tone="warning">
          {integrity.full
            ? 'The local activity queue is full; some activity could not be queued.'
            : 'Pending activity could not be stored for refresh recovery.'}{' '}
          Answering and grading remain available.
        </Alert>
      )}
    </section>
  );
}
