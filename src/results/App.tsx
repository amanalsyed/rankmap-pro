import { useEffect, useState } from 'react';
import AuditQueueBar from '../components/AuditQueueBar';
import { openUpgrade } from '../components/FreePlanNotice';
import Icon from '../components/Icon';
import { rowId } from '../components/lead-text';
import LeadSheet from '../components/LeadSheet';
import LeadTools from '../components/LeadTools';
import ScanStatus from '../components/ScanStatus';
import Shell, { PageHeader } from '../components/Shell';
import { useAuditQueue } from '../hooks/useAuditQueue';
import { useGbpAudit } from '../hooks/useGbpAudit';
import { usePlanCapabilities } from '../hooks/usePlanCapabilities';
import { useProcessedLeads } from '../hooks/useProcessedLeads';
import { useScanState } from '../hooks/useScanState';
import { downloadCsv } from '../utils/csv-export';
import LeadTable from './LeadTable';

export default function App() {
  const { plan, loading: planLoading } = usePlanCapabilities();
  const { state, loaded } = useScanState();
  const { auditingId, auditError, handleAuditGbp, handleViewAudit } = useGbpAudit();
  const { queue } = useAuditQueue();
  const [openId, setOpenId] = useState<string | null>(null);

  const { progress, params, sessionName, viewingArchived, batchScan } = state;
  const { status } = progress;
  const active = status === 'scanning' || status === 'paused' || status === 'enriching';
  const list = useProcessedLeads(state.results);
  const { filteredCount, totalCount } = list;
  const freePlan = !planLoading && plan === 'free';
  const openLead = state.results.find((lead) => lead.id === openId);
  const queueStatus = (id: string) =>
    queue.items.find((item) => item.kind === 'scan' && item.key === id)?.status;

  useEffect(() => setOpenId(null), [state.sessionId]);

  const closeLead = () => {
    if (openId) document.getElementById(rowId(openId))?.focus({ preventScroll: true });
    setOpenId(null);
  };

  const exportCsv = async () => {
    const result = await downloadCsv(list.processed);
    if (!result.ok && result.error) window.alert(result.error);
  };

  const place = params ? `${params.niche} in ${batchScan ? `${batchScan.cities.length} cities` : params.location}` : '';
  const subtitle = [sessionName, place].filter(Boolean).join(', ');

  return (
    <Shell
      active="results"
      fixed
      side={loaded && status !== 'idle' ? <ScanStatus state={state} queue={queue} /> : null}
    >
      <div className="results-top">
        <PageHeader
          title={
            totalCount === 0
              ? 'Leads'
              : `${filteredCount === totalCount ? totalCount : `${filteredCount} of ${totalCount}`} ${totalCount === 1 ? 'lead' : 'leads'}`
          }
          subtitle={subtitle}
          actions={
            <button
              type="button"
              className="button is-primary"
              onClick={() => void exportCsv()}
              disabled={filteredCount === 0}
            >
              <Icon name="download" size={15} />
              Export CSV
            </button>
          }
        />

        {viewingArchived ? (
          <p className="notice is-info">
            This is a saved scan. Its results stay as they were unless you run a new scan from the popup.
          </p>
        ) : freePlan && totalCount > 0 ? (
          <p className="notice">
            <span>This scan is not saved to history on the free plan. Export the CSV before you close the browser.</span>
            <button type="button" className="btn-link" onClick={openUpgrade}>
              Upgrade to Lifetime
            </button>
          </p>
        ) : null}
        {auditError && auditingId !== openId ? (
          <p className="notice is-error" role="alert">
            {auditError}
          </p>
        ) : null}
        <AuditQueueBar />
        {totalCount > 0 ? <LeadTools list={list} /> : null}
      </div>

      <div className="results-body">
        {!loaded ? null : totalCount === 0 ? (
          <p className="leads-empty">
            {active
              ? 'No leads yet. They appear here as soon as they are found.'
              : status === 'idle'
                ? 'No scan yet. Open RankMap Pro from the Chrome toolbar to start one, or reopen a saved scan from History.'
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
          <LeadTable
            leads={list.processed}
            openId={openLead?.id ?? null}
            scanActive={active}
            auditStatus={(id) => (auditingId === id && !auditError ? 'running' : queueStatus(id))}
            onOpen={setOpenId}
            onAudit={(id, openWhenDone) => void handleAuditGbp(id, openWhenDone)}
            onViewAudit={(id) => void handleViewAudit(id)}
          />
        )}
        {openLead ? (
          <LeadSheet
            key={openLead.id}
            lead={openLead}
            freePlan={freePlan}
            scanActive={active}
            auditing={auditingId === openLead.id || queueStatus(openLead.id) === 'running'}
            waiting={queueStatus(openLead.id) === 'queued'}
            auditError={auditingId === openLead.id ? auditError : null}
            onAudit={(id, openWhenDone) => void handleAuditGbp(id, openWhenDone)}
            onViewAudit={(id) => void handleViewAudit(id)}
            onClose={closeLead}
          />
        ) : null}
      </div>
    </Shell>
  );
}
