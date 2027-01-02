import { useEffect } from 'react';
import { refreshUserState } from '../supabase/auth';
import Icon from '../components/Icon';

export default function BillingSuccessApp() {
  useEffect(() => {
    void refreshUserState();
    const timers = [2000, 5000, 10000].map((delay) =>
      window.setTimeout(() => {
        void refreshUserState();
      }, delay)
    );
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, []);

  const openSettings = () => {
    const settingsUrl = chrome.runtime.getURL('src/settings/index.html');
    void chrome.tabs.create({ url: settingsUrl, active: true });
  };

  return (
    <main className="billing-page">
      <div className="billing-card">
        <span className="billing-icon is-good">
          <Icon name="check" size={26} />
        </span>
        <h1>License activated</h1>
        <p>Your RankMap Pro Lifetime plan is now active, with unlimited scans and audits.</p>
        <div className="billing-actions">
          <button type="button" className="button is-primary" onClick={openSettings}>
            Open settings
          </button>
          <button type="button" className="button" onClick={() => window.close()}>
            Close tab
          </button>
        </div>
      </div>
    </main>
  );
}
