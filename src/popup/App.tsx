import { useEffect, useState } from 'react';
import { getBrandIconUrl, PRODUCT_NAME } from '../brand';
import { useAuditQueue } from '../hooks/useAuditQueue';
import { useAuth } from '../hooks/useAuth';
import { useGbpAudit } from '../hooks/useGbpAudit';
import { useProcessedLeads } from '../hooks/useProcessedLeads';
import { useScanState } from '../hooks/useScanState';
import { ADMIN_PANEL_URL } from '../supabase/config';
import Icon from '../components/Icon';
import { rowId } from '../components/lead-text';
import LeadSheet from '../components/LeadSheet';
import ScanStatus from '../components/ScanStatus';
import LeadList from './LeadList';
import ScanForm from './ScanForm';
import Welcome from './Welcome';

export default function App() {
  const { state, loaded, refreshState } = useScanState();
  const auth = useAuth();
  const { auditingId, auditError, handleAuditGbp, handleViewAudit } = useGbpAudit();
  const { queue } = useAuditQueue();
  const [planningNext, setPlanningNext] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const { status } = state.progress;
  const active = status === 'scanning' || status === 'paused' || status === 'enriching';
  const showForm = !active && (planningNext || status === 'idle');
  const list = useProcessedLeads(state.results);
  const openLead = showForm ? undefined : state.results.find((lead) => lead.id === openId);

  const queueStatus = queue.items.find(
    (item) => item.kind === 'scan' && item.key === openLead?.id
  )?.status;

  // A scan can also be started or opened elsewhere, e.g. from history.
  useEffect(() => {
    setPlanningNext(false);
    setOpenId(null);
  }, [state.sessionId]);

  // Keep the chosen row visible above the sheet.
  useEffect(() => {
    if (openLead) document.getElementById(rowId(openLead.id))?.scrollIntoView({ block: 'nearest' });
  }, [openLead?.id]);

  const closeLead = () => {
    if (openId) document.getElementById(rowId(openId))?.focus({ preventScroll: true });
    setOpenId(null);
  };

  const email = auth.state.profile?.email;
  const openDashboard = (tab?: 'settings') =>
    void chrome.runtime.sendMessage({ type: 'OPEN_DASHBOARD', tab });

  return (
    <div className="popup">
      <aside>
        <div className="brand">
          <img src={getBrandIconUrl()} alt="" width={30} height={30} />
          <h1>{PRODUCT_NAME}</h1>
        </div>

        {loaded ? (
          <>
            <ScanForm
              state={state}
              hidden={!showForm}
              onStarted={() => {
                setPlanningNext(false);
                void refreshState();
              }}
            />
            {showForm ? null : (
              <ScanStatus state={state} queue={queue} onNewScan={() => setPlanningNext(true)} />
            )}
          </>
        ) : null}

        <nav aria-label="Account">
          <button type="button" onClick={() => openDashboard()}>
            {auth.isSuperAdmin ? null : <Icon name="grid" size={15} />}
            Dashboard
          </button>
          {auth.isSuperAdmin ? (
            <button type="button" onClick={() => void chrome.tabs.create({ url: ADMIN_PANEL_URL })}>
              Admin
            </button>
          ) : null}
          {auth.status.configured && !auth.loading && auth.signedIn ? (
            <button
              type="button"
              className="is-icon"
              title={email ?? 'Account'}
              aria-label={email ? `Account, ${email}` : 'Account'}
              onClick={() => openDashboard('settings')}
            >
              <Icon name="user" />
            </button>
          ) : null}
        </nav>
      </aside>

      <main>
        {!loaded ? null : showForm ? (
          <Welcome
            leadCount={state.results.length}
            onBack={state.results.length > 0 ? () => setPlanningNext(false) : null}
          />
        ) : (
          <LeadList
            list={list}
            sessionName={state.sessionName}
            active={active}
            openId={openLead?.id ?? null}
            onOpen={setOpenId}
          />
        )}
        {openLead ? (
          <LeadSheet
            key={openLead.id}
            lead={openLead}
            freePlan={auth.state.profile?.plan === 'free'}
            scanActive={active}
            auditing={auditingId === openLead.id || queueStatus === 'running'}
            waiting={queueStatus === 'queued'}
            auditError={auditingId === openLead.id ? auditError : null}
            onAudit={(id, openWhenDone) => void handleAuditGbp(id, openWhenDone)}
            onViewAudit={(id) => void handleViewAudit(id)}
            onClose={closeLead}
          />
        ) : null}
      </main>
    </div>
  );
}
