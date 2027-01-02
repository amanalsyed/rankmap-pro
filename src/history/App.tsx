import Shell, { PageHeader } from '../components/Shell';
import HistoryPanel from './HistoryPanel';

export default function App() {
  return (
    <Shell active="history">
      <PageHeader title="History" subtitle="Reopen past scans and audits, or compare two runs." />
      <HistoryPanel />
    </Shell>
  );
}
