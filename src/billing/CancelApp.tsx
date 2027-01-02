import Icon from '../components/Icon';

export default function BillingCancelApp() {
  const openSettings = () => {
    const settingsUrl = chrome.runtime.getURL('src/settings/index.html');
    void chrome.tabs.create({ url: settingsUrl, active: true });
  };

  return (
    <main className="billing-page">
      <div className="billing-card">
        <span className="billing-icon">
          <Icon name="close" size={26} />
        </span>
        <h1>Purchase canceled</h1>
        <p>No charges were made. You can buy RankMap Pro any time from Settings.</p>
        <div className="billing-actions">
          <button type="button" className="button is-primary" onClick={openSettings}>
            Back to settings
          </button>
          <button type="button" className="button" onClick={() => window.close()}>
            Close tab
          </button>
        </div>
      </div>
    </main>
  );
}
