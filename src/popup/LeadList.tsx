import type { useProcessedLeads } from '../hooks/useProcessedLeads';
import type { BusinessLead } from '../types';
import { downloadCsv } from '../utils/csv-export';
import { computeOpportunityScore, formatOpportunityTier, type LeadSortKey } from '../utils/opportunity-score';
import Icon from './Icon';

interface LeadListProps {
  list: ReturnType<typeof useProcessedLeads>;
  sessionName: string | null | undefined;
  active: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
}

const CHIPS = [
  ['hasEmail', 'Email'],
  ['hasOwner', 'Owner'],
  ['top10Rank', 'Top 10'],
] as const;

export const rowId = (id: string) => `lead-${id}`;

export function rankText(lead: BusinessLead): string {
  return lead.mapsRank ? `#${lead.mapsRank} on Maps` : 'Maps rank unknown';
}

function reputationText(lead: BusinessLead): string {
  if (!lead.rating) return 'no reviews yet';
  return lead.reviews ? `${lead.rating} stars from ${lead.reviews} reviews` : `${lead.rating} stars`;
}

export default function LeadList({ list, sessionName, active, openId, onOpen }: LeadListProps) {
  const { filters, setFilters, filteredCount, totalCount } = list;
  const severalCities = new Set(list.processed.map((lead) => lead.scanCity)).size > 1;

  const openInTab = async () => {
    const url = chrome.runtime.getURL('src/results/index.html');
    try {
      await chrome.tabs.create({ url, active: true });
    } catch {
      await chrome.runtime.sendMessage({ type: 'OPEN_RESULTS' });
    }
  };

  const exportCsv = async () => {
    const result = await downloadCsv(list.processed);
    if (!result.ok && result.error) window.alert(result.error);
  };

  return (
    <>
      <header className="leads-header">
        <div>
          <h2>
            {filteredCount === totalCount ? totalCount : `${filteredCount} of ${totalCount}`}{' '}
            {totalCount === 1 ? 'lead' : 'leads'}
          </h2>
          {sessionName ? <p title={sessionName}>{sessionName}</p> : null}
        </div>
        <button type="button" className="button" onClick={() => void openInTab()}>
          <Icon name="open" size={15} />
          Open in a tab
        </button>
        <button
          type="button"
          className="button is-primary"
          onClick={() => void exportCsv()}
          disabled={filteredCount === 0}
        >
          <Icon name="download" size={15} />
          Export CSV
        </button>
      </header>

      {totalCount > 0 ? (
        <div className="lead-tools">
          {CHIPS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              className="chip"
              aria-pressed={filters[key]}
              onClick={() => setFilters({ ...filters, [key]: !filters[key] })}
            >
              {label}
            </button>
          ))}
          {list.activeFilterCount > 0 ? (
            <button type="button" className="clear-filters" onClick={list.resetFilters}>
              Clear
            </button>
          ) : null}
          <select
            aria-label="Google profile audit score"
            value={filters.maxGbpScore ?? ''}
            onChange={(e) =>
              setFilters({ ...filters, maxGbpScore: e.target.value ? Number(e.target.value) : null })
            }
          >
            <option value="">Any audit</option>
            {[40, 50, 60, 70].map((score) => (
              <option key={score} value={score}>
                Audit below {score}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort leads"
            value={list.sortKey}
            onChange={(e) => list.setSortKey(e.target.value as LeadSortKey)}
          >
            <option value="opportunity">Best opportunity</option>
            <option value="mapsRank">Maps rank</option>
            <option value="gbpScore">Weakest audit</option>
            <option value="reviews">Most reviews</option>
            <option value="name">Name</option>
          </select>
        </div>
      ) : null}

      <div className={`lead-scroll${openId ? ' has-sheet' : ''}`}>
        {totalCount === 0 ? (
          <p className="leads-empty">
            {active
              ? 'No leads yet. They appear here as soon as they are found.'
              : 'No businesses without a website were found. Try another city or business type.'}
          </p>
        ) : filteredCount === 0 ? (
          <p className="leads-empty">
            No leads match these filters.{' '}
            <button type="button" className="clear-filters" onClick={list.resetFilters}>
              Clear filters
            </button>
          </p>
        ) : (
          <ul>
            {list.processed.map((lead) => (
              <LeadRow
                key={lead.id}
                lead={lead}
                showCity={severalCities}
                open={lead.id === openId}
                onOpen={onOpen}
              />
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

interface LeadRowProps {
  lead: BusinessLead;
  showCity: boolean;
  open: boolean;
  onOpen: (id: string) => void;
}

function LeadRow({ lead, showCity, open, onOpen }: LeadRowProps) {
  const { total, tier, summary } = computeOpportunityScore(lead);
  const contacts = [
    lead.ownerName ? (['user', 'owner'] as const) : null,
    lead.emails?.length ? (['mail', 'email'] as const) : null,
    lead.phone ? (['phone', 'phone'] as const) : null,
  ].filter((entry) => entry !== null);

  return (
    <li>
      <button
        type="button"
        id={rowId(lead.id)}
        className="lead-row"
        aria-expanded={open}
        title={summary}
        onClick={() => onOpen(lead.id)}
      >
        <span className={`score is-${tier}`}>
          {total}
          <span className="sr-only"> {formatOpportunityTier(tier)}</span>
        </span>
        <span className="lead-text">
          <strong>{lead.name}</strong>
          <span>
            {rankText(lead)}, {reputationText(lead)}
            {showCity && lead.scanCity ? `, ${lead.scanCity}` : ''}
          </span>
        </span>
        <span className="lead-contacts">
          {contacts.map(([icon]) => (
            <Icon key={icon} name={icon} />
          ))}
          {contacts.length > 0 ? (
            <span className="sr-only">Has {contacts.map(([, label]) => label).join(', ')}</span>
          ) : null}
        </span>
        <Icon name="right" />
      </button>
    </li>
  );
}
