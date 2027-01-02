/** Every Google site our content scripts run on, regional ones included. */
const googleHostPatterns = () => [
  ...new Set((chrome.runtime.getManifest().content_scripts ?? []).flatMap((script) => script.matches ?? [])),
];

/** Push audit queue / completion updates to every open Google host tab. */
export function notifyGoogleHostTabs(payload: Record<string, unknown>): void {
  void chrome.tabs.query({ url: googleHostPatterns() }).then((tabs) => {
    for (const tab of tabs) {
      if (tab.id) chrome.tabs.sendMessage(tab.id, payload).catch(() => {});
    }
  });
}
