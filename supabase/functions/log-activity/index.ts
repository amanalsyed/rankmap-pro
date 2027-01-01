import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { clean, corsHeaders, json, readJsonObject } from '../_shared/http.ts';
import { createAdminClient, getUserFromRequest } from '../_shared/supabase-admin.ts';

const MAX_METADATA_CHARS = 2000;
const MAX_EVENTS_PER_MINUTE = 60;

const ALLOWED_EVENTS = new Set([
  'sign_in',
  'sign_out',
  'session_refresh',
  'scan_started',
  'batch_scan_started',
  'scan_completed',
  'audit_run',
  'quick_scan',
  'deep_scan',
  'local_scan',
  'license_activated',
  'csv_export',
  'quota_denied',
  'feedback_sent',
]);

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  try {
    const user = await getUserFromRequest(req);
    if (!user) return json({ error: 'Not authenticated' }, 401);

    const body = await readJsonObject(req);
    const eventType = clean(body?.event_type, 60);
    if (!body || !ALLOWED_EVENTS.has(eventType)) return json({ error: 'Invalid event_type' }, 400);

    const metadata =
      body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata)
        ? body.metadata
        : {};
    if (JSON.stringify(metadata).length > MAX_METADATA_CHARS) {
      return json({ error: 'metadata is too large' }, 400);
    }

    const admin = createAdminClient();
    const { count } = await admin
      .from('activity_events')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .gte('created_at', new Date(Date.now() - 60_000).toISOString());
    if ((count ?? 0) >= MAX_EVENTS_PER_MINUTE) return json({ error: 'Too many events' }, 429);

    const { error } = await admin.from('activity_events').insert({
      user_id: user.id,
      event_type: eventType,
      metadata: { ...metadata, extension_version: clean(body.extension_version, 40) || null },
    });
    if (error) throw new Error(error.message);

    return json({ ok: true });
  } catch (err) {
    console.error('[log-activity]', err instanceof Error ? err.message : err);
    return json({ error: 'Internal error' }, 500);
  }
});
