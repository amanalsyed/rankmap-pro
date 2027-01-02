import { useEffect, useMemo, useState, type ReactNode } from 'react';
import FreePlanNotice from '../components/FreePlanNotice';
import Icon from '../components/Icon';
import { compareSessions } from '../scan-sessions/compare';
import { formatSessionDate } from '../scan-sessions/naming';
import type { ScanSession } from '../scan-sessions/types';
import { localScanHistoryUrl, localScanPageUrl } from '../local-scan/open-local-scan';
import type { LocalScanSession } from '../local-scan/types';
import { useScanSessions } from '../hooks/useScanSessions';
import { useGbpAuditHistory } from '../hooks/useGbpAuditHistory';
import { historyAuditPageUrl } from '../gbp-audit/open-audit';
import { usePlanCapabilities } from '../hooks/usePlanCapabilities';

function formatAuditDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function AuditsSection() {
  const { history, loading, deleteAudit } = useGbpAuditHistory();

  if (loading) return <p className="empty-note">Loading audits…</p>;
  if (history.length === 0) {
    return (
      <p className="empty-note">
        No audits saved yet. Run one from a Google Maps listing or from your leads. The last 50 are kept.
      </p>
    );
  }
  return (
    <div className="rows">
      {history.map((entry) => (
        <Row
          key={entry.id}
          tile={entry.audit.score ?? '–'}
          title={entry.name}
          details={[
            entry.audit.score != null ? `Audit ${entry.audit.score}/100` : 'No score',
            entry.audit.snapshot.primaryCategory,
            entry.source === 'scan' ? 'from a lead scan' : 'from Maps',
            formatAuditDate(entry.auditedAt),
          ]}
          href={historyAuditPageUrl(entry.id)}
          deleteQuestion={`Delete audit for "${entry.name}"? This cannot be undone.`}
          onDelete={() => void deleteAudit(entry.id)}
        />
      ))}
    </div>
  );
}

function LocalScansSection() {
  const [sessions, setSessions] = useState<LocalScanSession[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () => {
      chrome.runtime
        .sendMessage({ type: 'LIST_LOCAL_SCANS' })
        .then((res: { sessions?: LocalScanSession[] }) => {
          setSessions(res?.sessions ?? []);
        })
        .catch(() => {}) // the worker is restarting; the next update loads the list
        .finally(() => setLoading(false));
    };

    load();

    const onMessage = (message: { type?: string }) => {
      if (message.type === 'HISTORY_SCOPE_CHANGED' || message.type === 'LOCAL_SCAN_STORE_UPDATE') {
        load();
      }
    };

    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, []);

  if (loading) return <p className="empty-note">Loading Local Scans…</p>;
  if (sessions.length === 0) {
    return (
      <p className="empty-note">
        No Local Scans saved yet. Search on Google Maps and use Quick Scan or Deep Scan above the results.
      </p>
    );
  }
  return (
    <>
      <div className="rows">
        {sessions.slice(0, 5).map((session) => (
          <Row
            key={session.id}
            tile={session.businesses.length}
            title={session.context.keyword}
            details={[
              session.mode === 'deep' ? 'Deep scan' : 'Quick scan',
              `${session.businesses.length} businesses`,
              session.fromCache ? 'cached' : null,
              formatSessionDate(session.createdAt),
            ]}
            href={localScanPageUrl(session.id)}
          />
        ))}
      </div>
      <p className="history-more">
        <a className="button" href={localScanHistoryUrl()}>
          {sessions.length > 5 ? `All ${sessions.length} Local Scans` : 'Compare Local Scans'}
        </a>
      </p>
    </>
  );
}

interface RowProps {
  tile: ReactNode;
  title: string;
  details: (string | null | undefined)[];
  tag?: ReactNode;
  current?: boolean;
  href?: string;
  onOpen?: () => void;
  deleteQuestion?: string;
  onDelete?: () => void;
}

function Row({ tile, title, details, tag, current, href, onOpen, deleteQuestion, onDelete }: RowProps) {
  return (
    <div className={`row${current ? ' is-current' : ''}`}>
      <span className="count-tile" aria-hidden="true">
        {tile}
      </span>
      <div className="row-text">
        <strong title={title}>{title}</strong>
        <small>{details.filter(Boolean).join(', ')}</small>
      </div>
      {tag}
      {href ? (
        <a className="button" href={href}>
          Open
        </a>
      ) : (
        <button type="button" className="button" onClick={onOpen}>
          Open
        </button>
      )}
      {onDelete ? (
        <button
          type="button"
          className="icon-button"
          aria-label={`Delete ${title}`}
          title="Delete"
          onClick={() => {
            if (window.confirm(deleteQuestion)) onDelete();
          }}
        >
          <Icon name="trash" />
        </button>
      ) : null}
    </div>
  );
}

const STATUS: Record<ScanSession['status'], [label: string, className: string]> = {
  complete: ['Finished', 'is-good'],
  running: ['Running', ''],
  stopped: ['Stopped', 'is-quiet'],
  error: ['Error', 'is-danger'],
};

function ComparePanel({ sessions }: { sessions: ScanSession[] }) {
  const [idA, setIdA] = useState(sessions[0]?.id ?? '');
  const [idB, setIdB] = useState(sessions[1]?.id ?? '');

  const comparison = useMemo(() => {
    const sessionA = sessions.find((s) => s.id === idA);
    const sessionB = sessions.find((s) => s.id === idB);
    if (!sessionA || !sessionB || sessionA.id === sessionB.id) return null;
    return compareSessions(sessionA, sessionB);
  }, [sessions, idA, idB]);

  if (sessions.length < 2) {
    return <p className="empty-note">Run at least two scans to compare results over time.</p>;
  }

  const rows: [string, number, number][] = comparison
    ? [
        ['Leads', comparison.statsA.leadCount, comparison.statsB.leadCount],
        ['Average opportunity score', comparison.statsA.avgOpportunityScore, comparison.statsB.avgOpportunityScore],
        ['With contact details', comparison.statsA.enrichedCount, comparison.statsB.enrichedCount],
        ['Audited', comparison.statsA.auditedCount, comparison.statsB.auditedCount],
        ['In the Maps top 10', comparison.statsA.topRankCount, comparison.statsB.topRankCount],
      ]
    : [];

  return (
    <>
      <div className="compare-picker">
        <SessionSelect label="First scan" sessions={sessions} value={idA} onChange={setIdA} />
        <SessionSelect label="Second scan" sessions={sessions} value={idB} onChange={setIdB} />
      </div>

      {comparison ? (
        <>
          <table className="data-table compare-table">
            <thead>
              <tr>
                <th></th>
                <th title={comparison.sessionA.name}>First scan</th>
                <th title={comparison.sessionB.name}>Second scan</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, a, b]) => (
                <tr key={label}>
                  <td>{label}</td>
                  <td>{a}</td>
                  <td>{b}</td>
                  <td>{a === b ? 'Same' : `${b > a ? '+' : '−'}${Math.abs(Math.round((b - a) * 10) / 10)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="section-hint">
            <strong>{comparison.sharedLeadIds.length}</strong> businesses appear in both scans,{' '}
            <strong>{comparison.onlyInA}</strong> only in the first and <strong>{comparison.onlyInB}</strong>{' '}
            only in the second.
          </p>
        </>
      ) : (
        <p className="empty-note">Pick two different scans to compare.</p>
      )}
    </>
  );
}

function SessionSelect({
  label,
  sessions,
  value,
  onChange,
}: {
  label: string;
  sessions: ScanSession[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {sessions.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </label>
  );
}

const VIEWS = ['Lead scans', 'Local Scans', 'Audits', 'Compare'] as const;

export default function HistoryPanel() {
  const { plan, loading: planLoading } = usePlanCapabilities();
  const { sessions, activeSessionId, loading, loadSession, deleteSession } = useScanSessions();
  const [view, setView] = useState<(typeof VIEWS)[number]>('Lead scans');

  if (!planLoading && plan === 'free') {
    return <FreePlanNotice title="History is not saved on the free plan" />;
  }

  if (loading) {
    return <p className="empty-note">Loading scan history…</p>;
  }

  return (
    <>
      <div className="view-switch" role="group" aria-label="What to show">
        {VIEWS.map((name) => (
          <button key={name} type="button" aria-pressed={name === view} onClick={() => setView(name)}>
            {name}
          </button>
        ))}
      </div>

      {view === 'Local Scans' ? <LocalScansSection /> : null}
      {view === 'Audits' ? <AuditsSection /> : null}
      {view === 'Compare' ? <ComparePanel sessions={sessions} /> : null}
      {view !== 'Lead scans' ? null : sessions.length === 0 ? (
        <p className="empty-note">
          No saved scans yet. Each new scan is saved here automatically, with a name like “Miami plumbers –
          Mar 2026”.
        </p>
      ) : (
        <div className="rows">
          {sessions.map((session) => {
            const [label, className] = STATUS[session.status];
            return (
              <Row
                key={session.id}
                tile={session.results.length}
                title={session.name}
                details={[
                  `${session.params.niche} in ${session.params.location}`,
                  `${session.results.length} ${session.results.length === 1 ? 'lead' : 'leads'} from ${session.progress.checked} checked`,
                  formatSessionDate(session.completedAt ?? session.startedAt),
                ]}
                tag={
                  <>
                    {session.id === activeSessionId ? <span className="tag">Open now</span> : null}
                    <span className={`tag ${className}`}>{label}</span>
                  </>
                }
                current={session.id === activeSessionId}
                onOpen={() => void loadSession(session.id)}
                deleteQuestion={`Delete "${session.name}"? This cannot be undone.`}
                onDelete={() => void deleteSession(session.id)}
              />
            );
          })}
        </div>
      )}
    </>
  );
}
