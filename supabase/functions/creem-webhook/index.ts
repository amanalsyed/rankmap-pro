// Creem.io webhook: creates licenses on checkout.completed, revokes them on refund.created.
//
// Creem retries any non-2xx response, so database failures must return 5xx: answering 200 would
// lose a paid license. Handlers are idempotent because the same event can arrive more than once.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { maskKey, normalizeLicenseKey } from '../_shared/license.ts';
import { createAdminClient } from '../_shared/supabase-admin.ts';

interface CreemLicense {
  id: string;
  key: string;
  activation_limit: number | null;
}

interface CreemWebhookPayload {
  id: string;
  eventType: string;
  object?: {
    id: string;
    order?: {
      id: string;
      customer: string;
      product: string;
      amount: number;
      currency: string;
    };
    customer?: { id: string; email: string };
    license_keys?: CreemLicense[];
    licenses?: CreemLicense[];
  };
}

function reply(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** Verify the HMAC-SHA256 hex signature. crypto.subtle.verify compares in constant time. */
async function isValidSignature(rawBody: string, signature: string, secret: string) {
  if (!/^[0-9a-f]{64}$/i.test(signature)) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  return crypto.subtle.verify('HMAC', key, bytes, encoder.encode(rawBody));
}

async function handleCheckout(payload: CreemWebhookPayload): Promise<Response> {
  const checkout = payload.object!;
  const order = checkout.order;
  const email = checkout.customer?.email?.trim().toLowerCase();
  const licenses = [...(checkout.license_keys ?? []), ...(checkout.licenses ?? [])].filter(
    (license) => normalizeLicenseKey(license?.key)
  );

  if (!order?.id) throw new Error(`checkout ${checkout.id} has no order`);
  if (licenses.length === 0) {
    console.warn('[Creem Webhook] checkout has no license keys:', checkout.id);
    return reply({ success: true, message: 'No licenses in checkout', licenses_count: 0 });
  }
  // The purchase email becomes the customer's login, so never store a made-up one.
  if (!email) throw new Error(`checkout ${checkout.id} has no customer email`);

  const supabase = createAdminClient();
  for (const license of licenses) {
    const normalizedKey = normalizeLicenseKey(license.key);
    const { error } = await supabase.from('licenses').insert({
      license_key: normalizedKey,
      creem_order_id: order.id,
      creem_license_id: license.id,
      email,
      status: 'active',
      metadata: {
        original_key: license.key, // Creem's API needs the dashes
        product_id: order.product,
        checkout_id: checkout.id,
        customer_id: order.customer,
        total: order.amount,
        currency: order.currency,
        activation_limit: license.activation_limit,
      },
    });

    // 23505 = already saved by an earlier delivery. Leave the row alone: setting it back to
    // 'active' would revive a license that has since been refunded or revoked.
    if (error && error.code !== '23505') {
      throw new Error(`saving license ${maskKey(normalizedKey)} failed: ${error.message}`);
    }
  }

  return reply({ success: true, message: 'Checkout processed', licenses_count: licenses.length });
}

async function handleRefund(payload: CreemWebhookPayload): Promise<Response> {
  const orderId = payload.object?.order?.id;
  if (!orderId) throw new Error(`refund ${payload.object?.id} has no order`);

  const supabase = createAdminClient();
  const { data: licenses, error: revokeError } = await supabase
    .from('licenses')
    .update({ status: 'refunded', updated_at: new Date().toISOString() })
    .eq('creem_order_id', orderId)
    .select('license_key');
  if (revokeError) throw new Error(`revoking licenses failed: ${revokeError.message}`);

  const keys = (licenses ?? []).map((license) => license.license_key);
  if (keys.length === 0) {
    console.warn('[Creem Webhook] refund for an order with no licenses:', orderId);
  } else {
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        plan: 'free',
        plan_expires_at: null,
        license_key: null,
        license_activated_at: null,
        lifetime_purchased_at: null,
      })
      .in('license_key', keys);
    if (profileError) throw new Error(`downgrading profiles failed: ${profileError.message}`);
  }

  return reply({ success: true, message: 'Refund processed', licenses_count: keys.length });
}

serve(async (req) => {
  if (req.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);

  try {
    const signature = req.headers.get('creem-signature');
    if (!signature) return reply({ error: 'Missing signature' }, 401);

    const secret = Deno.env.get('CREEM_WEBHOOK_SECRET');
    if (!secret) throw new Error('CREEM_WEBHOOK_SECRET not configured');

    const rawBody = await req.text();
    if (!(await isValidSignature(rawBody, signature, secret))) {
      console.error('[Creem Webhook] Invalid signature');
      return reply({ error: 'Invalid signature' }, 401);
    }

    let payload: CreemWebhookPayload;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return reply({ error: 'Invalid JSON payload' }, 400);
    }

    // Log ids only: bodies contain customer emails and license keys.
    console.log('[Creem Webhook] Received:', payload?.eventType, payload?.id);

    switch (payload?.eventType) {
      case 'checkout.completed':
        return await handleCheckout(payload);
      case 'refund.created':
        return await handleRefund(payload);
      default:
        return reply({ success: true, message: 'Event acknowledged' });
    }
  } catch (error) {
    console.error('[Creem Webhook] Error:', error instanceof Error ? error.message : error);
    return reply({ success: false, error: 'Webhook processing failed' }, 500);
  }
});
