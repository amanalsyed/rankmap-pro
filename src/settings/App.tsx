import Shell, { PageHeader } from '../components/Shell';
import SettingsPanel from './SettingsPanel';

export default function App() {
  return (
    <Shell active="settings">
      <PageHeader title="Settings" subtitle="Your plan, agency branding and contact lookup." />
      <SettingsPanel />
    </Shell>
  );
}
