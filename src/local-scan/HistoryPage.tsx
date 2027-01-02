import { useEffect, useMemo, useState } from 'react';
import FreePlanNotice from '../components/FreePlanNotice';
import Icon from '../components/Icon';
import Shell, { PageHeader, PageMessage } from '../components/Shell';
import { compareLocalScanSessions } from './compare';
import { localScanPageUrl } from './open-local-scan';
import type { LocalScanSession } from './types';
import { usePlanCapabilities } from '../hooks/usePlanCapabilities';

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(iso)
    );
  } catch {
    return iso;
  }
}

function sessionLabel(session: LocalScanSession): string {
  const mode = session.mode === 'deep' ? 'Deep' : 'Quick';
  return `${session.context.keyword}, ${mode}, ${session.businesses.length} listings, ${formatDate(session.createdAt)}`;
}

export default function HistoryPage() {
  const { plan, loading: planLoading } = usePlanCapabilities();
  const [sessions, setSessions] = useState<LocalScanSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [idA, setIdA] = useState('');
  const [idB, setIdB] = useState('');

  const load = () => {
    chrome.runtime
      .sendMessage({ type: 'LIST_LOCAL_SCANS' })
      .then((res: { sessions?: LocalScanSession[] }) => {
        const list = res?.sessions ?? [];
        setSessions(list);
        setIdA(list[0]?.id ?? '');
        setIdB(list[1]?.id ?? '');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!planLoading && plan !== 'free') load();
  }, [plan, planLoading]);

  const comparison = useMemo(() => {
    const a = sessions.find((s) => s.id === idA);
    const b = sessions.find((s) => s.id === idB);
    if (!a || !b || a.id === b.id) return null;
    return compareLocalScanSessions(a, b);
  }, [sessions, idA, idB]);

  if (!planLoading && plan === 'free') {
    return (
      <Shell active="local-scan">
        <FreePlanNotice title="Local Scans are not saved on the free plan" />
      </Shell>
    );
  }

  if (loading) {
    return (
      <Shell active="local-scan">
        <PageMessage title="Loading Local Scans…" />
      </Shell>
    );
  }

  const stats = comparison
    ? [
        ['First scan', `${comparison.statsA.businessCount} listings`, comparison.statsA.avgRating],
        ['Second scan', `${comparison.statsB.businessCount} listings`, comparison.statsB.avgRating],
      ]
    : [];

  return (
    <Shell active="local-scan">
      <PageHeader
        title="Local Scans"
        subtitle="Who ranks for a search on Google Maps, and why. Start one with Quick Scan or Deep Scan above the Maps results."
      />

      <section className="section">
        <h2>Saved scans</h2>
        {sessions.length === 0 ? (
          <p className="empty-note">
            No Local Scans saved yet. Search on Google Maps and use Quick Scan or Deep Scan above the results.
          </p>
        ) : (
          <div className="rows">
            {sessions.map((session) => (
              <div key={session.id} className="row">
                <span className="count-tile" aria-hidden="true">
                  {session.businesses.length}
                </span>
                <div className="row-text">
                  <strong>{session.context.keyword}</strong>
                  <small>
                    {session.businesses.length} listings, {formatDate(session.createdAt)}
                    {session.fromCache ? ', from a recent scan' : ''}
                  </small>
                </div>
                <span className={`tag${session.mode === 'deep' ? '' : ' is-quiet'}`}>
                  {session.mode === 'deep' ? 'Deep' : 'Quick'}
                </span>
                <a className="button" href={localScanPageUrl(session.id)}>
                  Open
                </a>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Delete ${session.context.keyword}`}
                  title="Delete"
                  onClick={() => {
                    if (window.confirm('Delete this Local Scan?')) {
                      void chrome.runtime
                        .sendMessage({ type: 'DELETE_LOCAL_SCAN', sessionId: session.id })
                        .then(() => load());
                    }
                  }}
                >
                  <Icon name="trash" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <h2>Compare two scans</h2>
        {sessions.length < 2 ? (
          <p className="empty-note">Run at least two Local Scans to compare them.</p>
        ) : (
          <>
            <div className="compare-picker">
              {(
                [
                  ['First scan', idA, setIdA],
                  ['Second scan', idB, setIdB],
                ] as const
              ).map(([label, value, onChange]) => (
                <label key={label} className="field">
                  <span>{label}</span>
                  <select value={value} onChange={(e) => onChange(e.target.value)}>
                    {sessions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {sessionLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            {comparison ? (
              <>
                <dl className="stats local-scan-section-gap">
                  {stats.map(([label, listings, rating]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        {listings} <small>average rating {rating ?? 'unknown'}</small>
                      </dd>
                    </div>
                  ))}
                  <div>
                    <dt>In both scans</dt>
                    <dd>{comparison.sharedNames.length}</dd>
                  </div>
                </dl>
                {comparison.rankChanges.length > 0 ? (
                  <div className="local-scan-table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Business</th>
                          <th>First rank</th>
                          <th>Second rank</th>
                          <th>Change</th>
                        </tr>
                      </thead>
                      <tbody>
                        {comparison.rankChanges.slice(0, 15).map((row) => (
                          <tr key={row.name}>
                            <td>{row.name}</td>
                            <td>{row.rankA ?? '—'}</td>
                            <td>{row.rankB ?? '—'}</td>
                            <td>
                              {row.delta == null
                                ? '—'
                                : row.delta === 0
                                  ? 'Same'
                                  : row.delta > 0
                                    ? `Down ${row.delta}`
                                    : `Up ${Math.abs(row.delta)}`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </>
            ) : (
              <p className="empty-note">Pick two different scans to compare.</p>
            )}
          </>
        )}
      </section>
    </Shell>
  );
}
