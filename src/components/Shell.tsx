import type { ReactNode } from 'react';
import { getBrandIconUrl, PRODUCT_NAME } from '../brand';
import { dashboardPageUrl } from '../dashboard/open-dashboard';
import { localScanHistoryUrl } from '../local-scan/open-local-scan';
import Icon, { type IconName } from './Icon';
import './shell.css';

export type Section = 'dashboard' | 'results' | 'local-scan' | 'history' | 'settings';

const LINKS: { id: Section; label: string; icon: IconName; url: () => string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid', url: () => dashboardPageUrl() },
  { id: 'results', label: 'Leads', icon: 'list', url: () => chrome.runtime.getURL('src/results/index.html') },
  { id: 'local-scan', label: 'Local Scans', icon: 'chart', url: localScanHistoryUrl },
  { id: 'history', label: 'History', icon: 'clock', url: () => dashboardPageUrl('history') },
  { id: 'settings', label: 'Settings', icon: 'settings', url: () => dashboardPageUrl('settings') },
];

interface ShellProps {
  active?: Section;
  /** What this page adds to the dark panel, below the links. */
  side?: ReactNode;
  /** The page fills the window and scrolls inside itself. */
  fixed?: boolean;
  children: ReactNode;
}

export default function Shell({ active, side, fixed = false, children }: ShellProps) {
  return (
    <div className={`shell${fixed ? ' is-fixed' : ''}`}>
      <aside className="rail">
        <a className="brand" href={dashboardPageUrl()}>
          <img src={getBrandIconUrl()} alt="" width={30} height={30} />
          <strong>{PRODUCT_NAME}</strong>
        </a>
        <nav className="rail-links" aria-label="Pages">
          {LINKS.map(({ id, label, icon, url }) => (
            <a key={id} href={url()} aria-current={id === active ? 'page' : undefined}>
              <Icon name={icon} />
              {label}
            </a>
          ))}
        </nav>
        {side ? <div className="rail-side">{side}</div> : null}
      </aside>
      <main className="shell-main">{children}</main>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="shell-header">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p>{subtitle}</p> : null}
      </div>
      {actions ? <div className="shell-actions no-print">{actions}</div> : null}
    </header>
  );
}

/** Loading, empty and error states that take the whole page. */
export function PageMessage({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="page-message">
      <h1>{title}</h1>
      {children}
    </div>
  );
}
