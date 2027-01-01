/**
 * Custom storage adapter for Supabase auth that uses chrome.storage.local
 * instead of localStorage (which doesn't exist in MV3 service workers).
 */

const AUTH_STORAGE_KEY = 'supabase_auth_session';

async function read(): Promise<Record<string, string>> {
  const data = await chrome.storage.local.get(AUTH_STORAGE_KEY);
  return (data[AUTH_STORAGE_KEY] as Record<string, string>) ?? {};
}

let writes: Promise<void> = Promise.resolve();

/** All values share one object, so changes must wait for each other or one would be lost. */
function update(change: (storage: Record<string, string>) => void): Promise<void> {
  writes = writes
    .then(async () => {
      const storage = await read();
      change(storage);
      await chrome.storage.local.set({ [AUTH_STORAGE_KEY]: storage });
    })
    .catch((err) => console.error('[NWF] Could not save the sign-in session:', err));
  return writes;
}

export const chromeStorageAdapter = {
  async getItem(key: string): Promise<string | null> {
    try {
      await writes;
      return (await read())[key] ?? null;
    } catch {
      return null;
    }
  },

  setItem(key: string, value: string): Promise<void> {
    return update((storage) => {
      storage[key] = value;
    });
  },

  removeItem(key: string): Promise<void> {
    return update((storage) => {
      delete storage[key];
    });
  },
};

/** Forget the session on this device even if the server can't be told. */
export async function clearStoredSession(): Promise<void> {
  await writes;
  await chrome.storage.local.remove(AUTH_STORAGE_KEY);
}
