import Shell, { PageHeader } from '../components/Shell';
import HistoryPanel from '../history/HistoryPanel';
import SettingsPanel from '../settings/SettingsPanel';
import DashboardTab from './DashboardTab';
import { parseDashboardTab } from './open-dashboard';

const tab = parseDashboardTab(new URLSearchParams(window.location.search).get('tab'));

export default function App() {
  if (tab === 'history') {
    return (
      <Shell active="history">
        <PageHeader title="History" subtitle="Reopen past scans and audits, or compare two runs." />
        <HistoryPanel />
      </Shell>
    );
  }
  if (tab === 'settings') {
    return (
      <Shell active="settings">
        <PageHeader title="Settings" subtitle="Your plan, agency branding and contact lookup." />
        <SettingsPanel />
      </Shell>
    );
  }
  return (
    <Shell active="dashboard">
      <DashboardTab />
    </Shell>
  );
}
