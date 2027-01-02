import type { AuditQueueSnapshot } from '../gbp-audit/audit-queue-types';
import { computeScanSummaryStats } from '../scan/scan-summary';
import type { ScanState } from '../types';
import Icon from './Icon';
import Ring from './Ring';

const TITLES: Record<ScanState['progress']['status'], string> = {
  idle: '',
  scanning: 'Scanning Google Maps',
  paused: 'Paused',
  enriching: 'Finding contact details',
  complete: 'Scan finished',
  error: 'Scan stopped early',
};

const send = (type: string) => void chrome.runtime.sendMessage({ type });

interface ScanStatusProps {
  state: ScanState;
  queue: AuditQueueSnapshot;
  /** Left out where there is no scan form to go to. */
  onNewScan?: () => void;
}

export default function ScanStatus({ state, queue, onNewScan }: ScanStatusProps) {
  const { progress, params, batchScan, viewingArchived } = state;
  const { status, checked, target } = progress;
  const active = status === 'scanning' || status === 'paused' || status === 'enriching';
  const cities = batchScan?.cities.length ?? 0;
  const enriching = progress.enriching ?? 0;
  const summary = computeScanSummaryStats(progress, state.results.length);
  const stopped = status === 'complete' && progress.message?.startsWith('Scan stopped');

  return (
    <section className="scan-status" aria-label="Scan progress">
      <div className="scan-subject">
        <strong>{params?.niche}</strong>
        <span>
          {batchScan ? `${cities} ${cities === 1 ? 'city' : 'cities'}` : params?.location}
        </span>
      </div>

      <Ring value={checked} max={target} label="Businesses checked" caption={`of ${target} checked`} />

      <div className="scan-state" role="status">
        <strong>{viewingArchived ? 'Saved scan' : stopped ? 'Scan stopped' : TITLES[status]}</strong>
        {status === 'error' && progress.message ? <p>{progress.message}</p> : null}
        {batchScan?.active && progress.batchCityIndex ? (
          <p>
            City {progress.batchCityIndex} of {progress.batchCityTotal}
            {progress.batchCity ? `: ${progress.batchCity}` : ''}
          </p>
        ) : null}
      </div>

      <dl>
        <div>
          <dt>No website</dt>
          <dd>{progress.withoutWebsite}</dd>
        </div>
        {status === 'complete' && !batchScan ? (
          <div>
            <dt>Has a website</dt>
            <dd>{summary.skipped}</dd>
          </div>
        ) : null}
        {status === 'complete' && summary.notScanned > 0 ? (
          <div>
            <dt>Not scanned</dt>
            <dd>{summary.notScanned}</dd>
          </div>
        ) : null}
        {enriching > 0 || status === 'enriching' ? (
          <div>
            <dt>Finding contacts</dt>
            <dd>{enriching}</dd>
          </div>
        ) : null}
      </dl>

      <AuditQueueLine queue={queue} />

      <div className="scan-controls">
        {status === 'scanning' ? (
          <button type="button" onClick={() => send('PAUSE_SCAN')}>
            <Icon name="pause" size={14} />
            Pause
          </button>
        ) : null}
        {status === 'paused' ? (
          <button type="button" className="is-light" onClick={() => send('RESUME_SCAN')}>
            <Icon name="play" size={14} />
            Resume
          </button>
        ) : null}
        {active ? (
          <button type="button" className="is-stop" onClick={() => send('STOP_SCAN')}>
            <Icon name="stop" size={14} />
            Stop
          </button>
        ) : onNewScan ? (
          <button type="button" className="is-light" onClick={onNewScan}>
            New scan
          </button>
        ) : null}
      </div>
    </section>
  );
}

function AuditQueueLine({ queue }: { queue: AuditQueueSnapshot }) {
  if (!queue.running && queue.queuedCount === 0) return null;
  return (
    <p className="audit-line" role="status">
      {queue.running ? `Auditing ${queue.running.name}` : `${queue.queuedCount} ${queue.queuedCount === 1 ? 'audit' : 'audits'} waiting`}
      {queue.running && queue.remainingCount > 0 ? `, ${queue.remainingCount} remaining` : ''}
    </p>
  );
}
