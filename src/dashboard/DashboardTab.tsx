import { useEffect, useMemo, useState } from 'react';
import AuditQueueBar from '../components/AuditQueueBar';
import FreePlanNotice from '../components/FreePlanNotice';
import Icon from '../components/Icon';
import { PageHeader } from '../components/Shell';
import { usePlanCapabilities } from '../hooks/usePlanCapabilities';
import { useScanSessions } from '../hooks/useScanSessions';
import type { LocalScanSession } from '../local-scan/types';
import { formatSessionDate } from '../scan-sessions/naming';
import { dashboardPageUrl } from './open-dashboard';

const RECENT = 10;

export default function DashboardTab() {
  const { plan, loading: planLoading } = usePlanCapabilities();
  const { sessions, loading, loadSession } = useScanSessions();
  const [localScans, setLocalScans] = useState<LocalScanSession[] | null>(null);
  const freePlan = !planLoading && plan === 'free';

  useEffect(() => {
    if (planLoading || plan === 'free') return;
    chrome.runtime
      .sendMessage({ type: 'LIST_LOCAL_SCANS' })
      .then((res: { sessions?: LocalScanSession[] }) => setLocalScans(res?.sessions ?? []))
      .catch(() => setLocalScans([]));
  }, [plan, planLoading]);

  const totals = useMemo(
    () => ({
      leads: sessions.reduce((sum, session) => sum + session.results.length, 0),
      complete: sessions.filter((session) => session.status === 'complete').length,
    }),
    [sessions]
  );

  if (freePlan) {
    return (
      <>
        <AuditQueueBar />
        <FreePlanNotice title="Your scans are not saved on the free plan" />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Dashboard"
        subtitle="Start a new scan from the RankMap Pro button in the Chrome toolbar."
        actions={
          <>
            <button
              type="button"
              className="button"
              onClick={() => void chrome.runtime.sendMessage({ type: 'OPEN_LOCAL_SCAN_LATEST' })}
            >
              Latest Local Scan
            </button>
            <a className="button is-primary" href={chrome.runtime.getURL('src/results/index.html')}>
              Current leads
            </a>
          </>
        }
      />

      <dl className="stats">
        {[
          ['Leads saved', loading ? '…' : totals.leads],
          ['Lead scans', loading ? '…' : sessions.length],
          ['Finished scans', loading ? '…' : totals.complete],
          ['Local Scans', localScans?.length ?? '…'],
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value.toLocaleString()}</dd>
          </div>
        ))}
      </dl>

      <div className="section">
        <AuditQueueBar />
      </div>

      <section className="section">
        <div className="section-head">
          <h2>Recent scans</h2>
          {sessions.length > RECENT ? (
            <a className="clear-filters" href={dashboardPageUrl('history')}>
              All {sessions.length} scans
            </a>
          ) : null}
        </div>
        {loading ? (
          <p className="empty-note">Loading recent scans…</p>
        ) : sessions.length === 0 ? (
          <p className="empty-note">
            No saved scans yet. Each scan is saved here automatically, with a name like “Miami plumbers – Mar 2026”.
          </p>
        ) : (
          <ul className="rows">
            {sessions.slice(0, RECENT).map((session) => (
              <li key={session.id}>
                <button type="button" className="row" onClick={() => void loadSession(session.id)}>
                  <span className="count-tile">{session.results.length}</span>
                  <span className="row-text">
                    <strong>{session.name}</strong>
                    <small>
                      {session.results.length} {session.results.length === 1 ? 'lead' : 'leads'},{' '}
                      {formatSessionDate(session.completedAt ?? session.startedAt)}
                    </small>
                  </span>
                  <Icon name="right" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
