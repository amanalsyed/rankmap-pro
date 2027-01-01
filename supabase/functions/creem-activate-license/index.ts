// Activates a license for the signed-in user.
//
// Creem keys usually allow one activation, so the order matters:
//   1. claim the license in our database (one conditional update, so two users can't both win)
//   2. activate with Creem, and release the claim if Creem rejects the key
//   3. record the activation, then upgrade the account
// If step 3 fails the user can simply retry: a recorded activation is never sent to Creem again.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { corsHeaders, json, readJsonObject } from '../_shared/http.ts';
import { licenseKeyCandidates, maskKey, normalizeLicenseKey } from '../_shared/license.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

const CREEM_TIMEOUT_MS = 10_000;

type CreemResult =
  | { outcome: 'activated'; instanceId: string | null }
  | { outcome: 'rejected'; message: string }
  | { outcome: 'unavailable' };

function friendlyCreemError(raw: unknown): string {
  const message = String(Array.isArray(raw) ? raw[0] : (raw ?? '')).toLowerCase();
  if (message.includes('not found')) {
    return 'License key not found. Please check your key and try again.';
  }
  if (message.includes('limit')) {
    return 'This license has reached its activation limit. Each license can only be activated once. Please contact support if you need to deactivate a previous installation.';
  }
  if (message.includes('expired')) {
    return 'This license has expired. Please purchase a new license or contact support.';
  }
  if (message.includes('disabled') || message.includes('revoked')) {
    return 'This license has been disabled or revoked. Please contact support for assistance.';
  }
  if (message.includes('invalid')) {
    return 'Invalid license key format. Please check your key and try again.';
  }
  return 'License activation failed. Please contact support.';
}

async function activateWithCreem(key: string, instanceName: string): Promise<CreemResult> {
  const apiKey = Deno.env.get('CREEM_API_KEY');
  if (!apiKey) throw new Error('CREEM_API_KEY not configured');
  const baseUrl =
    Deno.env.get('CREEM_API_BASE_URL') ??
    (apiKey.startsWith('creem_test_') ? 'https://test-api.creem.io/v1' : 'https://api.creem.io/v1');

  try {
    const res = await fetch(`${baseUrl}/licenses/activate`, {
      method: 'POST',
      headers: { 'x-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, instance_name: instanceName }),
      signal: AbortSignal.timeout(CREEM_TIMEOUT_MS),
    });
    const data = await res.json().catch(() => null);

    if (res.ok) return { outcome: 'activated', instanceId: data?.instance?.id ?? null };
    // 5xx, rate limiting, or a bad API key on our side says nothing about the customer's license.
    if (res.status >= 500 || [401, 403, 408, 429].includes(res.status)) {
      console.error('[Activate License] Creem unavailable, status', res.status);
      return { outcome: 'unavailable' };
    }
    console.error('[Activate License] Creem rejected the key, status', res.status);
    return { outcome: 'rejected', message: friendlyCreemError(data?.message) };
  } catch (error) {
    console.error('[Activate License] Creem unreachable:', error instanceof Error ? error.name : '');
    return { outcome: 'unavailable' };
  }
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405);

  try {
    const body = await readJsonObject(req);
    const candidates = licenseKeyCandidates(body?.license_key);
    if (candidates.length === 0) {
      return json({ success: false, error: 'License key is required' }, 400);
    }

    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    if (!token) return json({ success: false, error: 'Not authenticated' }, 401);

    const admin = createAdminClient();
    const {
      data: { user },
      error: userError,
    } = await admin.auth.getUser(token);
    if (userError || !user) {
      return json({ success: false, error: 'Invalid authentication' }, 401);
    }

    const { data: license, error: licenseError } = await admin
      .from('licenses')
      .select('*')
      .in('license_key', candidates)
      .limit(1)
      .maybeSingle();
    if (licenseError) throw new Error(`license lookup: ${licenseError.message}`);
    if (!license) {
      return json(
        {
          success: false,
          error: 'License key not found. Please check your key or contact support.',
        },
        404
      );
    }
    if (license.status !== 'active') {
      return json({ success: false, error: `License is ${license.status}` }, 400);
    }

    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('license_key, email, account_status')
      .eq('id', user.id)
      .maybeSingle();
    if (profileError) throw new Error(`profile lookup: ${profileError.message}`);
    if (profile?.account_status && profile.account_status !== 'active') {
      return json(
        { success: false, error: `Your account is ${profile.account_status}. Contact support.` },
        403
      );
    }
    if (profile?.license_key && profile.license_key !== license.license_key) {
      return json(
        {
          success: false,
          error: 'You already have a different license activated',
          current_license: profile.license_key,
        },
        400
      );
    }

    // Step 1: claim. Matches only a free license or one this user already holds.
    const now = new Date().toISOString();
    const { data: claimed, error: claimError } = await admin
      .from('licenses')
      .update({ user_id: user.id, updated_at: now })
      .eq('id', license.id)
      .eq('status', 'active')
      .or(`user_id.is.null,user_id.eq.${user.id}`)
      // PostgREST needs every column used in or() to be selected as well.
      .select('id, user_id, activated_at');
    if (claimError) throw new Error(`claim: ${claimError.message}`);
    if (!claimed?.length) {
      return json(
        { success: false, error: 'This license is already activated by another account' },
        400
      );
    }

    // Step 2: Creem, unless an earlier attempt already used the activation.
    const activatedAt: string = claimed[0].activated_at ?? now;
    if (!claimed[0].activated_at) {
      const result = await activateWithCreem(
        license.metadata?.original_key || license.license_key,
        user.email || user.id
      );

      if (result.outcome === 'rejected') {
        const { error: releaseError } = await admin
          .from('licenses')
          .update({ user_id: null })
          .eq('id', license.id)
          .eq('user_id', user.id)
          .is('activated_at', null);
        if (releaseError) console.error('[Activate License] release:', releaseError.message);
        return json({ success: false, error: result.message }, 400);
      }

      // If Creem is down we go ahead: the key came from a signed webhook, so it is a real
      // purchase. The flag lets support reconcile it later.
      const { error: recordError } = await admin
        .from('licenses')
        .update({
          activated_at: activatedAt,
          metadata: {
            ...(license.metadata ?? {}),
            ...(result.outcome === 'activated'
              ? { creem_instance_id: result.instanceId }
              : { creem_activation_pending: true }),
          },
        })
        .eq('id', license.id);
      if (recordError) throw new Error(`recording activation: ${recordError.message}`);
    }

    // Step 3: give anonymous accounts the purchase email, and the key as their password.
    const licenseEmail: string | null = license.email || null;
    let accountEmail: string | null = user.email || null;
    let warning: string | undefined;
    if (licenseEmail && (!user.email || user.is_anonymous)) {
      const { error: upgradeError } = await admin.auth.admin.updateUserById(user.id, {
        email: licenseEmail,
        email_confirm: true,
        password: normalizeLicenseKey(license.license_key),
      });
      if (!upgradeError) {
        accountEmail = licenseEmail;
      } else if (upgradeError.code === 'email_exists' || upgradeError.status === 422) {
        // The purchase email already has its own account. The customer has paid and the key is
        // spent, so still unlock this account rather than leave them with nothing.
        console.warn('[Activate License] purchase email already registered, user', user.id);
        warning =
          'Your license is active on this device, but the purchase email already has an account. Contact support to use the license on other devices.';
      } else {
        throw new Error(`account upgrade: ${upgradeError.message}`);
      }
    }

    const upgrade = {
      id: user.id,
      license_key: license.license_key,
      license_activated_at: activatedAt,
      lifetime_purchased_at: now,
      plan: 'lifetime',
      plan_expires_at: null,
    };
    let { error: updateError } = await admin
      .from('profiles')
      .upsert({ ...upgrade, email: accountEmail });
    if (updateError?.code === '23505') {
      // Another profile still shows this email. Keep this profile's email, unlock the plan.
      ({ error: updateError } = await admin.from('profiles').upsert(upgrade));
    }
    if (updateError) throw new Error(`profile upgrade: ${updateError.message}`);

    const { error: eventError } = await admin.from('activity_events').insert({
      user_id: user.id,
      event_type: 'license_activated',
      metadata: { license_key: maskKey(license.license_key), source: 'creem' },
    });
    if (eventError) console.error('[Activate License] activity log:', eventError.message);

    return json({
      success: true,
      message: 'License activated successfully',
      plan: 'lifetime',
      activated_at: activatedAt,
      email: accountEmail,
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    console.error('[Activate License] Error:', error instanceof Error ? error.message : error);
    return json(
      {
        success: false,
        error:
          'We could not finish activating your license. Please try again in a moment. It is safe to retry.',
      },
      500
    );
  }
});
