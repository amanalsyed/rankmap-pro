/** chrome.storage in memory, asynchronous like the real one. */
export function fakeChrome() {
  const area = () => {
    const data: Record<string, unknown> = {};
    const tick = () => new Promise((r) => setTimeout(r, 1));
    return {
      data,
      async get(keys?: string | string[] | null) {
        await tick();
        const wanted = keys == null ? Object.keys(data) : [keys].flat();
        return structuredClone(Object.fromEntries(wanted.filter((k) => k in data).map((k) => [k, data[k]])));
      },
      async set(items: Record<string, unknown>) {
        await tick();
        Object.assign(data, structuredClone(items));
      },
      async remove(keys: string | string[]) {
        await tick();
        for (const k of [keys].flat()) delete data[k];
      },
    };
  };
  const chrome = { storage: { local: area(), session: area() }, runtime: { sendMessage: async () => undefined } };
  (globalThis as any).chrome = chrome;
  return chrome;
}
