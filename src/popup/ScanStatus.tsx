import type { AuditQueueSnapshot } from '../gbp-audit/audit-queue-types';
import { computeScanSummaryStats } from '../scan/scan-summary';
import type { ScanState } from '../types';
import Icon from './Icon';

const RADIUS = 76;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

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
  onNewScan: () => void;
}

export default function ScanStatus({ state, queue, onNewScan }: ScanStatusProps) {
  const { progress, params, batchScan, viewingArchived } = state;
  const { status, checked, target } = progress;
  const active = status === 'scanning' || status === 'paused' || status === 'enriching';
  const share = target > 0 ? Math.min(1, checked / target) : 0;
  const cities = batchScan?.cities.length ?? 0;
  const enriching = progress.enriching ?? 0;
  const stopped = status === 'complete' && progress.message?.startsWith('Scan stopped');

  return (
    <section className="scan-status" aria-label="Scan progress">
      <div className="scan-subject">
        <strong>{params?.niche}</strong>
        <span>
          {batchScan ? `${cities} ${cities === 1 ? 'city' : 'cities'}` : params?.location}
        </span>
      </div>

      <div
        className="ring"
        role="progressbar"
        aria-label="Businesses checked"
        aria-valuemin={0}
        aria-valuenow={checked}
        aria-valuemax={Math.max(target, checked)}
      >
        <svg aria-hidden="true" viewBox="0 0 172 172">
          <circle cx="86" cy="86" r={RADIUS} />
          {share > 0 ? (
            <circle
              className="ring-value"
              cx="86"
              cy="86"
              r={RADIUS}
              strokeDasharray={`${share * CIRCUMFERENCE} ${CIRCUMFERENCE}`}
            />
          ) : null}
        </svg>
        <div>
          <strong>{checked}</strong>
          <span>of {target} checked</span>
        </div>
      </div>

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
            <dd>{computeScanSummaryStats(progress, state.results.length).skipped}</dd>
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
        ) : (
          <button type="button" className="is-light" onClick={onNewScan}>
            New scan
          </button>
        )}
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
