import { useEffect, useRef, type ReactNode } from 'react';
import AuditExportMenu from '../components/AuditExportMenu';
import { formatEmailConfidence } from '../enrichment/email-validation';
import type { BusinessLead } from '../types';
import { formatAuditAge, isAuditStale } from '../utils/audit-freshness';
import { computeOpportunityScore, formatOpportunityTier } from '../utils/opportunity-score';
import Icon from './Icon';
import { rankText } from './LeadList';

const PROFILES = [
  ['facebook', 'Facebook'],
  ['instagram', 'Instagram'],
  ['linkedin', 'LinkedIn'],
  ['twitter', 'Twitter'],
  ['tiktok', 'TikTok'],
  ['yelp', 'Yelp'],
  ['yellowpages', 'Yellow Pages'],
  ['bbb', 'BBB'],
  ['angi', 'Angi'],
  ['thumbtack', 'Thumbtack'],
  ['manta', 'Manta'],
  ['foursquare', 'Foursquare'],
  ['mapquest', 'MapQuest'],
] as const;

interface LeadSheetProps {
  lead: BusinessLead;
  freePlan: boolean;
  scanActive: boolean;
  auditing: boolean;
  waiting: boolean;
  auditError: string | null;
  onAudit: (id: string, openWhenDone?: boolean) => void;
  onViewAudit: (id: string) => void;
  onClose: () => void;
}

export default function LeadSheet(props: LeadSheetProps) {
  const { lead, freePlan, scanActive, onClose } = props;
  const closeRef = useRef<HTMLButtonElement>(null);
  const { total, tier, summary } = computeOpportunityScore(lead);
  const profiles = PROFILES.filter(([key]) => lead[key]);
  const emails = lead.emails ?? [];
  // Contact lookup can be off, or the scan stopped before it got to this lead.
  const missing =
    lead.enrichmentStatus !== 'pending' ? 'Not found' : scanActive ? 'Still looking…' : 'Not looked up';

  useEffect(() => closeRef.current?.focus(), []);

  return (
    <section
      className="sheet"
      aria-label={`Details for ${lead.name}`}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return;
        e.preventDefault(); // otherwise Chrome closes the whole popup
        onClose();
      }}
    >
      <header>
        <span className={`score is-${tier}`} title={summary}>
          {total}
        </span>
        <div>
          <h3>{lead.name}</h3>
          <p>
            {formatOpportunityTier(tier)} prospect, {rankText(lead)}
            {lead.category ? `, ${lead.category}` : ''}
          </p>
        </div>
        <button ref={closeRef} type="button" className="sheet-close" aria-label="Close details" onClick={onClose}>
          <Icon name="close" size={17} />
        </button>
      </header>

      <dl className="sheet-facts">
        <Fact icon="phone" label="Phone">
          {lead.phone || 'Not listed'}
        </Fact>
        <Fact icon="mail" label="Email">
          {emails.length > 0
            ? emails.map((entry) => (
                <span key={entry.address} className="email" title={lead.emailSources}>
                  {entry.address} <em className={`is-${entry.confidence}`}>{formatEmailConfidence(entry.confidence)}</em>
                </span>
              ))
            : missing}
        </Fact>
        <Fact icon="user" label="Owner">
          {lead.ownerName ? (
            <>
              {lead.ownerName}
              {lead.ownerTitle ? ` (${lead.ownerTitle})` : ''}{' '}
              {lead.ownerLinkedIn ? <ExternalLink href={lead.ownerLinkedIn}>LinkedIn</ExternalLink> : null}
            </>
          ) : (
            missing
          )}
        </Fact>
        <Fact icon="pin" label="Address">
          {lead.address || 'Not listed'}
        </Fact>
        <Fact icon="open" label="Profiles" wide>
          {profiles.length > 0
            ? profiles.map(([key, label]) => (
                <ExternalLink key={key} href={lead[key]}>
                  {label}
                </ExternalLink>
              ))
            : missing}
          {freePlan ? (
            <button
              type="button"
              className="unlock"
              title="Upgrade to Lifetime to unlock all contact sources"
              onClick={() => void chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD', tab: 'settings' })}
            >
              <Icon name="lock" size={13} />
              Unlock all sources
            </button>
          ) : null}
        </Fact>
      </dl>

      <AuditActions {...props} />
    </section>
  );
}

function AuditActions({ lead, auditing, waiting, auditError, onAudit, onViewAudit }: LeadSheetProps) {
  const audit = lead.gbpAudit;
  const done = audit?.status === 'done' && audit.score !== null;
  const running = !auditError && (auditing || audit?.status === 'running');
  const age = done ? formatAuditAge(audit.auditedAt) : null;

  return (
    <>
      <div className="sheet-actions">
        {running || waiting ? (
          <button type="button" className="button" disabled>
            {running ? 'Auditing…' : 'Audit waiting its turn'}
          </button>
        ) : done ? (
          <button type="button" className="button is-soft" onClick={() => onViewAudit(lead.id)}>
            Audit {audit.score}/100, view report
          </button>
        ) : (
          <button
            type="button"
            className="button is-primary"
            title="Shift+click to open the report when the audit finishes"
            onClick={(e) => onAudit(lead.id, e.shiftKey)}
          >
            Audit profile
          </button>
        )}
        {lead.mapsUrl ? (
          <a className="button" href={lead.mapsUrl} target="_blank" rel="noopener noreferrer">
            <Icon name="pin" size={15} />
            Open in Maps
          </a>
        ) : null}
      </div>

      {auditError ? (
        <p className="sheet-note is-error" role="alert">
          {auditError}
        </p>
      ) : audit?.status === 'error' && !running && !waiting ? (
        <p className="sheet-note is-error">The last audit failed. You can run it again.</p>
      ) : done && !running && !waiting ? (
        <div className="sheet-note">
          <span>
            {age}
            {isAuditStale(audit.auditedAt) ? ', may be outdated' : ''}
          </span>
          <button type="button" className="btn-audit-link" onClick={() => onAudit(lead.id)}>
            Refresh audit
          </button>
          <AuditExportMenu lead={lead} audit={audit} compact />
        </div>
      ) : null}
    </>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function Fact({
  icon,
  label,
  wide = false,
  children,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? 'is-wide' : undefined}>
      <Icon name={icon} size={15} />
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
