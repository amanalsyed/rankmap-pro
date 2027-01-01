import type { SupabaseClient } from '@supabase/supabase-js';
import { isServerProblem } from './auth';

export interface LicenseActivationResult {
  success: boolean;
  error?: string;
  plan?: string;
  /** Activated, but something needs the user's attention. */
  warning?: string;
}

const UNREACHABLE = 'Could not reach the server. Check your connection and try again.';

async function callFunction(
  client: SupabaseClient,
  name: string,
  licenseKey: string
): Promise<{ data: Record<string, any> | null; error: string | null }> {
  const { data, error } = await client.functions.invoke(name, { body: { license_key: licenseKey } });
  if (!error) return data?.success ? { data, error: null } : { data: null, error: data?.error ?? 'Invalid license key' };

  // The explanation is in the body of the error response.
  const body = await (error.context as Response | undefined)?.json?.().catch(() => null);
  return { data: null, error: body?.error ?? UNREACHABLE };
}

/**
 * Activate a license, signing in to the account it belongs to. That account's password is the
 * license key, so the same key signs the user in on a new device. `licenseKey` must already be
 * cleaned up (no spaces or dashes, upper case).
 */
export async function activateLicense(
  client: SupabaseClient,
  licenseKey: string
): Promise<LicenseActivationResult> {
  const validated = await callFunction(client, 'creem-validate-license', licenseKey);
  if (!validated.data) return { success: false, error: validated.error! };
  const email = validated.data.license?.email as string | undefined;
  if (!email) return { success: false, error: 'This license has no email. Please contact support.' };
  const credentials = { email, password: licenseKey };

  let {
    data: { session },
  } = await client.auth.getSession();
  if (session) {
    const { data, error } = await client.auth.getUser();
    // Only drop the session if the server says it is invalid. It may be the free account.
    if (isServerProblem(error)) return { success: false, error: UNREACHABLE };
    if (!data.user) {
      await client.auth.signOut();
      session = null;
    }
  }

  // Every install starts with an anonymous session, so a returning customer has one too.
  if (!session || session.user.is_anonymous) {
    const { error } = await client.auth.signInWithPassword(credentials);
    if (!error && validated.data.license.activated_at) return { success: true, plan: 'lifetime' };
    if (error && isServerProblem(error)) return { success: false, error: UNREACHABLE };
    if (error && !session) {
      // New customer: activation turns this anonymous account into theirs.
      const { error: anonymousError } = await client.auth.signInAnonymously();
      if (anonymousError) return { success: false, error: anonymousError.message };
    }
  }

  const activated = await callFunction(client, 'creem-activate-license', licenseKey);
  if (!activated.data) return { success: false, error: activated.error! };

  // Pick up the email and password the server has just set. If that fails the session still works.
  const { error } = await client.auth.signInWithPassword(credentials);
  if (error) await client.auth.refreshSession();

  return { success: true, plan: activated.data.plan, warning: activated.data.warning };
}
