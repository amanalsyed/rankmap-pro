const POLL_MS = 150;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Wait until the tab has finished loading the page it was last sent to. Polls instead of
 * listening, so it doesn't matter whether the load finished before or after this was called.
 * Returns false if the tab is gone or still loading after `timeoutMs`.
 */
export async function waitForTabLoad(tabId: number, timeoutMs = 15000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === 'complete' && !tab.pendingUrl) return true;
    } catch {
      return false;
    }
    await wait(POLL_MS);
  }
  return false;
}

export interface WorkerTab {
  /** Show `url` in this tab, opening it in the background if it isn't there. */
  open(url: string): Promise<number | null>;
  /** Close it, unless the user is looking at it. */
  close(): Promise<void>;
}

/**
 * A background tab the service worker reuses. Its id is kept in session storage because
 * Chrome shuts the worker down when idle, and a forgotten tab would stay open for good.
 */
export function createWorkerTab(name: string): WorkerTab {
  const key = `workerTab:${name}`;
  const savedId = async () => (await chrome.storage.session.get(key))[key] as number | undefined;

  return {
    async open(url) {
      const id = await savedId();
      if (id !== undefined) {
        try {
          await chrome.tabs.update(id, { url });
          return id;
        } catch {
          // Closed by the user.
        }
      }
      const tab = await chrome.tabs.create({ url, active: false });
      if (tab.id === undefined) return null;
      await chrome.storage.session.set({ [key]: tab.id });
      return tab.id;
    },
    async close() {
      const id = await savedId();
      if (id === undefined) return;
      await chrome.storage.session.remove(key);
      try {
        if (!(await chrome.tabs.get(id)).active) await chrome.tabs.remove(id);
      } catch {
        // Already closed.
      }
    },
  };
}
