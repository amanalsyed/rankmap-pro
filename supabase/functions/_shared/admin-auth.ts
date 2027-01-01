import { json } from './http.ts';
import { createAdminClient, getUserFromRequest } from './supabase-admin.ts';

export interface AdminContext {
  adminId: string;
  adminEmail: string | null;
}

export async function requireSuperAdmin(req: Request): Promise<AdminContext | Response> {
  const user = await getUserFromRequest(req);
  // json() adds CORS headers; without them the browser hides the reason from the dashboard.
  if (!user) return json({ error: 'Not authenticated' }, 401);

  const admin = createAdminClient();
  const { data: profile, error } = await admin
    .from('profiles')
    .select('id, email, is_super_admin, account_status')
    .eq('id', user.id)
    .single();

  if (error || !profile?.is_super_admin || profile.account_status !== 'active') {
    return json({ error: 'Forbidden — super admin only' }, 403);
  }

  return { adminId: user.id, adminEmail: profile.email ?? user.email ?? null };
}

/** Record an admin action. The action has already happened, so a failure is logged, not thrown. */
export async function logAdminAction(
  adminId: string,
  action: string,
  targetUserId: string | null,
  details: Record<string, unknown> = {}
) {
  const admin = createAdminClient();
  const { error } = await admin.from('admin_audit_log').insert({
    admin_id: adminId,
    action,
    target_user_id: targetUserId,
    details,
  });
  if (error) console.error(`[admin-audit] could not record ${action}:`, error.code, error.message);
}
