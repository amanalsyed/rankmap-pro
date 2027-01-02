// Checks a license key against our database (filled by creem-webhook).
//
// Returns the purchase email for an active key: the extension signs in with email + key, and
// holding the key already grants the account.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { corsHeaders, json, readJsonObject } from '../_shared/http.ts';
import { licenseKeyCandidates } from '../_shared/license.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

const INACTIVE_MESSAGES: Record<string, string> = {
  revoked: 'This license has been revoked. Please contact support for assistance.',
  refunded: 'This license was refunded and is no longer valid.',
  expired: 'This license has expired. Please purchase a new license.',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ success: false, error: 'Method not allowed' }, 405);

  try {
    const body = await readJsonObject(req);
    const candidates = licenseKeyCandidates(body?.license_key);
    if (candidates.length === 0) {
      return json({ success: false, error: 'License key is required' }, 400);
    }

    const { data: license, error } = await createAdminClient()
      .from('licenses')
      .select('license_key, email, status, activated_at')
      .in('license_key', candidates)
      .limit(1)
      .maybeSingle();
    // Don't report an outage as "key not found": the customer would think the key is bad.
    if (error) throw new Error(error.message);

    if (!license) {
      return json(
        {
          success: false,
          error:
            'License key not found. Please check that you entered it correctly. If you just purchased, please wait a few moments and try again.',
        },
        404
      );
    }

    if (license.status !== 'active') {
      return json(
        {
          success: false,
          error: INACTIVE_MESSAGES[license.status] ?? 'License is not active',
          status: license.status,
        },
        400
      );
    }

    return json({
      success: true,
      license: {
        key: license.license_key,
        email: license.email,
        status: license.status,
        activated_at: license.activated_at,
      },
    });
  } catch (error) {
    console.error('[Validate License] Error:', error instanceof Error ? error.message : error);
    return json(
      { success: false, error: 'Could not check the license right now. Please try again.' },
      500
    );
  }
});
