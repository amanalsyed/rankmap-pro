import { profilesOf, rowId } from '../components/lead-text';
import type { AuditQueueItem } from '../gbp-audit/audit-queue-types';
import type { BusinessLead } from '../types';
import { formatAuditAge, isAuditStale } from '../utils/audit-freshness';
import { computeOpportunityScore, formatOpportunityTier } from '../utils/opportunity-score';

type AuditStatus = AuditQueueItem['status'] | undefined;

interface LeadTableProps {
  leads: BusinessLead[];
  openId: string | null;
  scanActive: boolean;
  auditStatus: (id: string) => AuditStatus;
  onOpen: (id: string) => void;
  onAudit: (id: string, openWhenDone?: boolean) => void;
  onViewAudit: (id: string) => void;
}

/** The facts to compare leads by. Everything else about a lead is in its details. */
export default function LeadTable({ leads, auditStatus, openId, ...rest }: LeadTableProps) {
  const showCity = new Set(leads.map((lead) => lead.scanCity)).size > 1;

  return (
    <div className="lead-table">
      <table>
        <thead>
          <tr>
            <th>Score</th>
            <th>Business</th>
            {showCity ? <th>City</th> : null}
            <th className="is-number">Maps rank</th>
            <th>Reviews</th>
            <th>Phone</th>
            <th className="col-email">Email</th>
            <th className="col-owner">Owner</th>
            <th className="col-profiles is-number">Profiles</th>
            <th>Audit</th>
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => (
            <LeadRow
              key={lead.id}
              lead={lead}
              showCity={showCity}
              open={lead.id === openId}
              auditStatus={auditStatus(lead.id)}
              {...rest}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface LeadRowProps extends Omit<LeadTableProps, 'leads' | 'openId' | 'auditStatus'> {
  lead: BusinessLead;
  showCity: boolean;
  open: boolean;
  auditStatus: AuditStatus;
}

function LeadRow({ lead, showCity, open, scanActive, auditStatus, onOpen, onAudit, onViewAudit }: LeadRowProps) {
  const { total, tier, summary } = computeOpportunityScore(lead);
  const emails = lead.emails ?? [];
  const profiles = profilesOf(lead);
  const missing =
    lead.enrichmentStatus !== 'pending' ? 'None found' : scanActive ? 'Looking…' : 'Not looked up';

  return (
    <tr className={open ? 'is-open' : undefined} onClick={() => onOpen(lead.id)}>
      <td>
        <span className={`score is-${tier}`} title={summary}>
          {total}
          <span className="sr-only"> {formatOpportunityTier(tier)}</span>
        </span>
      </td>
      <td className="col-name">
        <button type="button" id={rowId(lead.id)} aria-expanded={open} title={`Show details for ${lead.name}`}>
          {lead.name}
        </button>
        <small title={lead.address}>{[lead.category, lead.address].filter(Boolean).join(', ')}</small>
      </td>
      {showCity ? <td>{lead.scanCity}</td> : null}
      <td className="is-number">{lead.mapsRank ? `#${lead.mapsRank}` : <i>Unknown</i>}</td>
      <td>
        {lead.rating ? (
          <>
            {lead.rating} <i>({lead.reviews || 0})</i>
          </>
        ) : (
          <i>None</i>
        )}
      </td>
      <td>{lead.phone || <i>Not listed</i>}</td>
      <td className="col-email" title={emails.map((entry) => entry.address).join(', ')}>
        {emails.length > 0 ? (
          <>
            {emails[0].address}
            {emails.length > 1 ? <i> +{emails.length - 1}</i> : null}
          </>
        ) : (
          <i>{missing}</i>
        )}
      </td>
      <td className="col-owner" title={lead.ownerName}>
        {lead.ownerName || <i>{missing}</i>}
      </td>
      <td className="col-profiles is-number" title={profiles.map(([, label]) => label).join(', ')}>
        {profiles.length}
      </td>
      <td onClick={(e) => e.stopPropagation()}>
        <AuditButton lead={lead} status={auditStatus} onAudit={onAudit} onViewAudit={onViewAudit} />
      </td>
    </tr>
  );
}

function AuditButton({
  lead,
  status,
  onAudit,
  onViewAudit,
}: {
  lead: BusinessLead;
  status: AuditStatus;
  onAudit: LeadTableProps['onAudit'];
  onViewAudit: LeadTableProps['onViewAudit'];
}) {
  const audit = lead.gbpAudit;
  if (status === 'running' || audit?.status === 'running') return <i>Auditing…</i>;
  if (status === 'queued') return <i>Waiting</i>;
  if (audit?.status === 'done' && audit.score !== null) {
    const stale = isAuditStale(audit.auditedAt);
    return (
      <button
        type="button"
        className="button is-soft"
        title={`View report. ${formatAuditAge(audit.auditedAt) ?? ''}${stale ? ', may be outdated' : ''}`}
        onClick={() => onViewAudit(lead.id)}
      >
        {audit.score}/100{stale ? ', old' : ''}
      </button>
    );
  }
  return (
    <button
      type="button"
      className="button"
      title="Shift+click to open the report when the audit finishes"
      onClick={(e) => onAudit(lead.id, e.shiftKey)}
    >
      {audit?.status === 'error' ? 'Try again' : 'Audit'}
    </button>
  );
}
