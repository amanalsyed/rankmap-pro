import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { snapshotToRows } from '../audit/links';
import type { AuditFinding, GbpAudit } from '../audit/types';
import { AuditWhiteLabelBranding } from '../components/AuditWhiteLabelBranding';
import AuditExportMenu from '../components/AuditExportMenu';
import Icon, { type IconName } from '../components/Icon';
import { profilesOf } from '../components/lead-text';
import Ring from '../components/Ring';
import Shell, { PageHeader, PageMessage } from '../components/Shell';
import type { GbpAuditHistoryEntry, StandaloneGbpAuditEntry } from '../gbp-audit/types';
import { useGbpAuditStore } from '../hooks/useGbpAuditStore';
import { useScanState } from '../hooks/useScanState';
import { useWhiteLabelSettings } from '../hooks/useWhiteLabelSettings';
import { formatMapsRank, normalizeBusinessLead, type BusinessLead } from '../types';
import { formatEmailConfidence } from '../enrichment/email-validation';
import { printAuditAsPdf } from '../utils/audit-export';
import { formatAuditAge, isAuditStale, STALE_AUDIT_DAYS } from '../utils/audit-freshness';

function getUrlParams(): { leadId: string; placeId: string; auditId: string; mode: string; print: boolean } {
  const params = new URLSearchParams(window.location.search);
  return {
    leadId: params.get('leadId') ?? '',
    placeId: params.get('placeId') ?? '',
    auditId: params.get('auditId') ?? '',
    mode: params.get('mode') ?? '',
    print: params.get('print') === '1',
  };
}

function entryToLead(entry: StandaloneGbpAuditEntry): BusinessLead {
  const snap = entry.audit.snapshot;
  return normalizeBusinessLead({
    id: entry.placeId,
    name: entry.name,
    mapsUrl: entry.mapsUrl,
    category: snap.primaryCategory ?? '',
    address: snap.address ?? '',
    phone: snap.phone ?? '',
    rating: snap.rating != null ? String(snap.rating) : '',
    reviews: snap.reviewCount != null ? String(snap.reviewCount) : '',
    mapsRank: null,
    hasWebsite: false,
    emails: entry.emails,
    facebook: entry.facebook,
    instagram: entry.instagram,
    linkedin: entry.linkedin,
    twitter: entry.twitter,
    youtube: entry.youtube,
    tiktok: entry.tiktok,
    yelp: entry.yelp,
    yellowpages: entry.yellowpages,
    bbb: entry.bbb,
    angi: entry.angi,
    thumbtack: entry.thumbtack,
    manta: entry.manta,
    foursquare: entry.foursquare,
    mapquest: entry.mapquest,
    otherSocial: entry.otherSocial,
    ownerName: entry.ownerName,
    ownerTitle: entry.ownerTitle,
    ownerLinkedIn: entry.ownerLinkedIn,
    ownerSource: entry.ownerSource,
    facebookSource: entry.facebookSource,
    instagramSource: entry.instagramSource,
    linkedinSource: entry.linkedinSource,
    twitterSource: entry.twitterSource,
    tiktokSource: entry.tiktokSource,
    yelpSource: entry.yelpSource,
    yellowpagesSource: entry.yellowpagesSource,
    bbbSource: entry.bbbSource,
    angiSource: entry.angiSource,
    thumbtackSource: entry.thumbtackSource,
    mantaSource: entry.mantaSource,
    foursquareSource: entry.foursquareSource,
    mapquestSource: entry.mapquestSource,
    emailSources: entry.emailSources,
    enrichmentStatus: entry.enrichmentStatus,
  });
}

const FINDINGS = [
  ['critical', 'Critical issues', 'alert', 'is-danger'],
  ['needsImprovement', 'Needs improvement', 'alert', 'is-warning'],
  ['good', 'Good', 'check', 'is-good'],
] as const;

function FindingsList({
  title,
  icon,
  tone,
  items,
}: {
  title: string;
  icon: IconName;
  tone: string;
  items: AuditFinding[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="findings">
      <h3>
        <span className={`tag ${tone}`}>{items.length}</span> {title}
      </h3>
      <ul>
        {items.map((item) => (
          <li key={item.id}>
            <span className={`finding-icon ${tone}`}>
              <Icon name={icon} size={17} />
            </span>
            <div>
              <strong>{item.label}</strong>
              <p>{item.message}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Contact details found for the business, as label and content. */
function contactRows(lead: BusinessLead): [label: string, value: ReactNode][] {
  const rows: [string, ReactNode][] = [];
  const emails = lead.emails ?? [];
  if (emails.length > 0) {
    rows.push([
      'Emails',
      emails.map((entry) => `${entry.address} (${formatEmailConfidence(entry.confidence)})`).join(', '),
    ]);
  }
  if (lead.ownerName) {
    rows.push(['Owner or decision maker', lead.ownerTitle ? `${lead.ownerName} (${lead.ownerTitle})` : lead.ownerName]);
  }
  for (const [key, label] of profilesOf(lead)) {
    rows.push([
      label,
      <a href={lead[key]} target="_blank" rel="noopener noreferrer">
        View profile
      </a>,
    ]);
  }
  return rows;
}

function AuditReportView({
  lead,
  audit,
  standalone,
  placeId,
  autoPrint = false,
}: {
  lead: BusinessLead;
  audit: GbpAudit;
  standalone: boolean;
  placeId?: string;
  autoPrint?: boolean;
}) {
  const snapshotRows = useMemo(() => snapshotToRows(audit.snapshot, lead), [audit.snapshot, lead]);
  const { settings: whiteLabelSettings } = useWhiteLabelSettings();
  const [refreshing, setRefreshing] = useState(false);
  const [printed, setPrinted] = useState(false);

  useEffect(() => {
    if (!autoPrint || printed || audit.status !== 'done') return;
    const timer = window.setTimeout(() => {
      printAuditAsPdf();
      setPrinted(true);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [autoPrint, printed, audit.status]);

  const ageLabel = formatAuditAge(audit.auditedAt);
  const stale = isAuditStale(audit.auditedAt);

  const [refreshError, setRefreshError] = useState('');

  const handleRefreshAudit = useCallback(async () => {
    setRefreshing(true);
    setRefreshError('');
    try {
      const reply = await chrome.runtime.sendMessage(
        standalone && placeId
          ? { type: 'REFRESH_STANDALONE_AUDIT', placeId }
          : { type: 'AUDIT_GBP', leadId: lead.id, openWhenDone: false }
      );
      if (!reply?.ok) setRefreshError(reply?.error || 'The audit could not be started.');
    } catch {
      setRefreshError('The audit could not be started.');
    } finally {
      window.setTimeout(() => setRefreshing(false), 2000);
    }
  }, [standalone, placeId, lead.id]);

  const score = audit.score ?? 0;
  const refreshNotice = refreshError ? (
    <p className="notice is-error no-print" role="alert">
      {refreshError}
    </p>
  ) : null;

  // Nothing was read, so a score or "no website" here would be a made-up finding.
  if (audit.status === 'error') {
    return (
      <Shell active={standalone ? undefined : 'results'}>
        <PageMessage title="This audit didn't finish">
          <p>
            {lead.name}: {audit.errorMessage ?? 'The business profile could not be read.'}
          </p>
          {refreshNotice}
          <button className="button is-primary" onClick={() => void handleRefreshAudit()} disabled={refreshing}>
            {refreshing ? 'Starting…' : 'Try again'}
          </button>
        </PageMessage>
      </Shell>
    );
  }

  const auditedAt = audit.auditedAt ? new Date(audit.auditedAt).toLocaleString() : 'Date unknown';
  const contacts = contactRows(lead);

  return (
    <Shell
      active={standalone ? undefined : 'results'}
      side={
        <>
          <h2>GBP Optimization Score</h2>
          <Ring value={score} max={100} label="GBP optimization score" caption="out of 100" />
          <dl className="audit-counts">
            {FINDINGS.map(([key, title]) => (
              <div key={key}>
                <dt>{title}</dt>
                <dd>{audit[key].length}</dd>
              </div>
            ))}
          </dl>
        </>
      }
    >
      <AuditWhiteLabelBranding settings={whiteLabelSettings} />

      <PageHeader
        title={lead.name}
        subtitle={
          <>
            Google Business Profile audit
            {lead.mapsRank ? `, ${formatMapsRank(lead.mapsRank)}` : ''}
            <br />
            Audited {auditedAt}
            {ageLabel ? ` (${ageLabel})` : ''}
          </>
        }
        actions={
          <>
            {standalone ? (
              <button type="button" className="button" onClick={() => window.close()}>
                Close
              </button>
            ) : (
              <a className="button" href={chrome.runtime.getURL('src/results/index.html')}>
                Back to leads
              </a>
            )}
            <button
              type="button"
              className="button"
              onClick={() => void handleRefreshAudit()}
              disabled={refreshing}
              title="Run the audit again with the current Google Business Profile"
            >
              <Icon name="refresh" size={15} />
              {refreshing ? 'Refreshing…' : 'Refresh audit'}
            </button>
            <AuditExportMenu lead={lead} audit={audit} standalone={standalone} />
          </>
        }
      />

      <p className="print-score print-only">
        <strong>{score}/100</strong> GBP Optimization Score
      </p>

      <div className="audit-notices">
        {refreshNotice}
        {stale ? (
          <p className="notice no-print">
            This audit is more than {STALE_AUDIT_DAYS} days old. Refresh it to read the latest profile.
          </p>
        ) : null}
        {audit.errorMessage ? (
          <p className="notice">{audit.errorMessage} Only part of the profile is shown below.</p>
        ) : null}
        {!audit.snapshot.hasWebsite ? (
          <div className="no-website">
            <h2>No Website Found</h2>
            <p>
              The Google Business Profile lists no website.
              {lead.mapsRank
                ? ` The business ranks ${formatMapsRank(lead.mapsRank)}, but visitors have nowhere to go beyond Google.`
                : ''}
            </p>
          </div>
        ) : null}
      </div>

      <section className="section" aria-label="Findings">
        {FINDINGS.map(([key, title, icon, tone]) => (
          <FindingsList key={key} title={title} icon={icon} tone={tone} items={audit[key]} />
        ))}
      </section>

      {contacts.length > 0 ? (
        <section className="section">
          <h2>Contact details found</h2>
          <dl className="facts">
            {contacts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      <section className="section">
        <h2>Profile</h2>
        <dl className="facts">
          {snapshotRows.map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {audit.linkGroups.map((group) => (
        <section className="section" key={group.title}>
          <h2>{group.title}</h2>
          <div className="audit-links">
            {group.links.map((link) => (
              <a key={link.label} href={link.url} target="_blank" rel="noopener noreferrer">
                <span>
                  <strong>{link.label}</strong>
                  {link.description ? <small>{link.description}</small> : null}
                </span>
                <Icon name="open" size={15} />
              </a>
            ))}
          </div>
        </section>
      ))}
    </Shell>
  );
}

function AuditMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Shell>
      <PageMessage title={title}>{children}</PageMessage>
    </Shell>
  );
}

function ScanLeadAuditApp({ leadId, autoPrint }: { leadId: string; autoPrint: boolean }) {
  const { state, refreshState } = useScanState();
  const lead = state.results.find((item) => item.id === leadId) ?? null;
  const audit = lead?.gbpAudit;

  useEffect(() => {
    void refreshState();
    if (audit?.status === 'running' || audit?.status === 'pending') {
      const timer = window.setInterval(() => void refreshState(), 1500);
      return () => window.clearInterval(timer);
    }
  }, [refreshState, leadId, audit?.status]);

  if (!lead) {
    return <AuditMessage title="Loading business audit…" />;
  }

  if (!audit || audit.status === 'running' || audit.status === 'pending') {
    return (
      <AuditMessage title="Auditing…">
        <p>Reading the Google Business Profile of {lead.name}. This may take a few seconds.</p>
      </AuditMessage>
    );
  }

  return <AuditReportView lead={lead} audit={audit} standalone={false} autoPrint={autoPrint} />;
}

function StandaloneAuditApp({ placeId, autoPrint }: { placeId: string; autoPrint: boolean }) {
  const { getEntry, refreshStore } = useGbpAuditStore();
  const entry = getEntry(placeId);

  useEffect(() => {
    void refreshStore();
    if (entry?.audit.status === 'running' || entry?.audit.status === 'pending') {
      const timer = window.setInterval(() => void refreshStore(), 1500);
      return () => window.clearInterval(timer);
    }
  }, [refreshStore, placeId, entry?.audit.status]);

  const lead = useMemo(() => (entry ? entryToLead(entry) : null), [entry]);

  if (!entry || !lead) {
    return <AuditMessage title="Loading GBP audit…" />;
  }

  if (entry.audit.status === 'running' || entry.audit.status === 'pending') {
    return (
      <AuditMessage title="Auditing…">
        <p>Reading the Google Business Profile of {entry.name}. This may take a few seconds.</p>
      </AuditMessage>
    );
  }

  return (
    <AuditReportView
      lead={lead}
      audit={entry.audit}
      standalone={true}
      placeId={placeId}
      autoPrint={autoPrint}
    />
  );
}

function HistoryAuditApp({ auditId, autoPrint }: { auditId: string; autoPrint: boolean }) {
  const [entry, setEntry] = useState<GbpAuditHistoryEntry | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = (await chrome.runtime.sendMessage({
          type: 'GET_GBP_AUDIT_HISTORY',
          auditId,
        })) as { entry?: GbpAuditHistoryEntry | null };
        if (!cancelled) {
          setEntry(res?.entry ?? null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [auditId]);

  const lead = useMemo(() => (entry ? entryToLead(entry) : null), [entry]);

  if (loading) {
    return <AuditMessage title="Loading saved GBP audit…" />;
  }

  if (!entry || !lead) {
    return (
      <AuditMessage title="Saved audit not found">
        <p>It may have been deleted from history.</p>
      </AuditMessage>
    );
  }

  return (
    <AuditReportView
      lead={lead}
      audit={entry.audit}
      standalone={true}
      placeId={entry.placeId}
      autoPrint={autoPrint}
    />
  );
}

export default function App() {
  const { leadId, placeId, auditId, mode, print } = useMemo(() => getUrlParams(), []);

  if (mode === 'history' && auditId) {
    return <HistoryAuditApp auditId={auditId} autoPrint={print} />;
  }

  if (mode === 'standalone' && placeId) {
    return <StandaloneAuditApp placeId={placeId} autoPrint={print} />;
  }

  if (leadId) {
    return <ScanLeadAuditApp leadId={leadId} autoPrint={print} />;
  }

  return (
    <AuditMessage title="No business selected">
      <p>Use the GMB Audit button on a Google Maps listing, or open an audit from your leads.</p>
    </AuditMessage>
  );
}
