import type { useProcessedLeads } from '../hooks/useProcessedLeads';
import type { LeadSortKey } from '../utils/opportunity-score';

const CHIPS = [
  ['hasEmail', 'Email'],
  ['hasOwner', 'Owner'],
  ['top10Rank', 'Top 10'],
] as const;

/** Filters and sorting, shared by the popup and the full page. */
export default function LeadTools({ list }: { list: ReturnType<typeof useProcessedLeads> }) {
  const { filters, setFilters } = list;

  return (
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
  );
}
