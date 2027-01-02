export interface DayRow {
  d: string;
  installs: number;
  active: number;
  scans: number;
  /** In cents. */
  revenue: number;
}
export interface Ranked {
  label: string;
  count: number;
}
export interface Insights {
  days: number;
  currency: string;
  revenue_all_time: number;
  /** Twice `days` long: the previous period, then the current one. */
  series: DayRow[];
  active_users: { now: number; before: number };
  funnel: { installed: number; scanned: number; returned: number; paid: number };
  niches: Ranked[];
  locations: Ranked[];
  versions: Ranked[];
  usage: { scans: number; quick_scans: number; deep_scans: number; audits: number };
  totals: { users: number; free: number; lifetime: number; suspended: number; active_licenses: number };
  attention: {
    bugs: number;
    messages: number;
    unused_licenses: number;
    unconfirmed_licenses: number;
    at_limit: number;
  };
}

export interface Profile {
  id: string;
  email: string | null;
  plan: string;
  account_status: string | null;
  is_super_admin: boolean | null;
  license_key: string | null;
  created_at: string;
  suspended_at: string | null;
  deleted_at: string | null;
  suspended_reason: string | null;
}
export interface UserRow extends Profile {
  last_active_at: string | null;
  usage: { scans_used: number; audits_used: number; quick_scans_used: number; deep_scans_used: number };
}
export interface UsageRow {
  period_start: string;
  scans_used: number;
  quick_scans_used: number;
  businesses_deep_scanned: number;
  audits_used: number;
  enrichment_scans_used: number;
  csv_exports_used: number;
}
export interface License {
  id: string;
  license_key: string;
  email: string;
  status: string;
  user_id: string | null;
  created_at: string;
  activated_at: string | null;
  metadata: Record<string, unknown> | null;
}
export interface InboxItem {
  id: string;
  source: 'feedback' | 'contact';
  kind: 'contact' | 'bug' | 'feature' | 'general';
  name: string | null;
  email: string | null;
  phone: string | null;
  message: string;
  plan: string | null;
  extension_version: string | null;
  page_url: string | null;
  user_id: string | null;
  created_at: string;
  handled_at: string | null;
}
export interface ActivityEvent {
  id: string;
  user_id: string | null;
  event_type: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  profiles?: { email: string | null } | null;
}
export interface AuditEntry {
  id: string;
  admin_id: string | null;
  action: string;
  target_user_id: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
  admin?: { email: string | null } | null;
  target?: { email: string | null } | null;
}

export const LIMITS = [
  { key: 'scans_per_month', label: 'Lead scans', hint: 'Find businesses without a website' },
  { key: 'quick_scans_per_month', label: 'Quick rank checks', hint: 'Local rank scans' },
  { key: 'deep_scans_per_month', label: 'Deep-scanned businesses', hint: 'Counted per business, not per scan' },
  { key: 'audits_per_month', label: 'Profile audits', hint: 'Google Business Profile audits' },
  { key: 'enrichment_scans_per_month', label: 'Enrichment scans', hint: 'Scans that also look up contact details' },
  { key: 'csv_exports_per_month', label: 'CSV exports', hint: 'Lead list downloads' },
] as const;
export type LimitKey = (typeof LIMITS)[number]['key'];
/** -1 means unlimited. */
export type PlanLimits = { plan: string } & Record<LimitKey, number | null>;
