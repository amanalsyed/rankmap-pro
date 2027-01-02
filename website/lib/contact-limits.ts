import type { SupabaseClient } from '@supabase/supabase-js';

/** Per sender, and in all: the address is typed by the sender, so a script can vary it. */
const MAX_PER_EMAIL_PER_HOUR = 5;
const MAX_PER_HOUR = 60;

export async function isContactRateLimited(supabase: SupabaseClient, email: string): Promise<boolean> {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const recent = () =>
    supabase.from('contact_submissions').select('id', { count: 'exact', head: true }).gte('created_at', since);
  const [fromSender, all] = await Promise.all([recent().eq('email', email), recent()]);
  // If counting fails, accept the message: losing a real enquiry is worse than one spam row.
  if (fromSender.error || all.error) return false;
  return (fromSender.count ?? 0) >= MAX_PER_EMAIL_PER_HOUR || (all.count ?? 0) >= MAX_PER_HOUR;
}
