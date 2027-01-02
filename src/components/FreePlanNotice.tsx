import { PageMessage } from './Shell';

export function openUpgrade(): void {
  void chrome.runtime.sendMessage({ type: 'OPEN_SETTINGS' });
}

/** Saved scans need the paid plan; this takes the place of the list. */
export default function FreePlanNotice({ title }: { title: string }) {
  return (
    <PageMessage title={title}>
      <p>
        On the free plan, scan results and Local Scan reports are temporary and are cleared when you close
        your browser. Upgrade to Lifetime to keep every scan, on all your devices.
      </p>
      <button type="button" className="button is-primary" onClick={openUpgrade}>
        Upgrade to Lifetime
      </button>
    </PageMessage>
  );
}
