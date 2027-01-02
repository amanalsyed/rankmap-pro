import type { ActivityEvent, AuditEntry } from './types';

export const num = (n: number) => n.toLocaleString('en-US');
export const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;

export function money(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
    }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${currency}`; // not a currency code Intl knows
  }
}

/** Most users never give an email. The first six characters of their id tell them apart. */
export const guestName = (id: string) => `Guest ${id.slice(0, 6)}`;
export const userName = (user: { id: string; email: string | null }) => user.email || guestName(user.id);

const RELATIVE: [Intl.RelativeTimeFormatUnit, number][] = [
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];
export function ago(iso: string | null | undefined) {
  if (!iso) return 'Never';
  const seconds = (Date.now() - Date.parse(iso)) / 1000;
  if (seconds < 60) return 'Just now';
  if (seconds > 30 * 86_400) return day(iso);
  const [unit, size] = RELATIVE.find(([, s]) => seconds >= s)!;
  return new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' }).format(-Math.floor(seconds / size), unit);
}
export function day(iso: string) {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
}
export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
export const time = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { timeStyle: 'short' });
export function dayHeading(iso: string) {
  const date = new Date(iso);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(iso).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
}
/** "2027-01-02" is a UTC day. Parsing it as local time would show the day before in the Americas. */
export const utcDay = (d: string, options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' }) =>
  new Date(`${d.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });

export const maskKey = (key: string) => (key.length > 8 ? `${key.slice(0, 4)}••••${key.slice(-4)}` : key);

export const EVENTS: Record<string, string> = {
  scan_started: 'Scan started',
  batch_scan_started: 'Batch scan started',
  scan_completed: 'Scan finished',
  local_scan: 'Rank check',
  deep_scan: 'Deep rank check',
  audit_run: 'Audit',
  csv_export: 'CSV export',
  quota_denied: 'Hit a limit',
  license_activated: 'License activated',
  feedback_sent: 'Feedback sent',
  sign_in: 'Signed in',
  sign_out: 'Signed out',
};

const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null);
const count = (value: unknown) => (typeof value === 'number' ? value : 0);

/** What a user did, as the end of a sentence that starts with their name. */
export function describeEvent({ event_type: type, metadata }: ActivityEvent): string {
  const m = metadata ?? {};
  const niche = text(m.niche) ?? 'businesses';
  const keyword = text(m.keyword);
  switch (type) {
    case 'scan_started':
      return `started a scan for ${niche}${text(m.location) ? ` in ${text(m.location)}` : ''}`;
    case 'batch_scan_started':
      return `started a batch scan for ${niche} across ${plural(count(m.cities), 'city', 'cities')}`;
    case 'scan_completed':
      return `${m.stopped ? 'stopped a scan early' : 'finished a scan'} with ${plural(count(m.leads), 'lead')} from ${plural(count(m.checked), 'business', 'businesses')}`;
    case 'local_scan':
    case 'deep_scan':
      return `${type === 'deep_scan' ? 'deep-checked' : 'checked'} rankings${keyword ? ` for “${keyword}”` : ''} across ${plural(count(m.businesses), 'business', 'businesses')}`;
    case 'audit_run':
      return `audited ${text(m.name) ?? 'a business profile'}`;
    case 'csv_export':
      return `exported ${plural(count(m.rows), 'lead')} to CSV`;
    case 'quota_denied':
      return `hit the monthly ${text(m.type) ?? 'usage'} limit`;
    case 'license_activated':
      return 'activated a license';
    case 'feedback_sent':
      return `sent ${text(m.category) ?? 'some'} feedback`;
    case 'sign_in':
      return 'signed in';
    case 'sign_out':
      return 'signed out';
    default:
      return type.replace(/_/g, ' ');
  }
}

/** What an admin did. `target` is the user it was done to, shown after the sentence. */
export function describeAudit({ action, details }: AuditEntry): string {
  const d = details ?? {};
  switch (action) {
    case 'suspend_user':
      return `Suspended a user${text(d.reason) ? `: ${text(d.reason)}` : ''}`;
    case 'restore_user':
      return 'Restored a user';
    case 'delete_user':
      return 'Closed an account';
    case 'hard_delete_user':
      return `Permanently deleted ${text(d.deleted_user_id) ? guestName(String(d.deleted_user_id)).replace('Guest', 'user') : 'a user'}`;
    case 'change_plan':
      return `Moved a user to the ${text(d.plan) ?? '?'} plan`;
    case 'reset_usage':
      return 'Reset a user’s monthly usage';
    case 'generate_impersonation_link':
      return 'Created a sign-in link for a user';
    case 'revoke_license':
      return `Revoked license ${text(d.license_key) ? maskKey(String(d.license_key)) : ''}`.trim();
    case 'reassign_license':
      return `Moved license ${text(d.license_key) ? maskKey(String(d.license_key)) : ''} to a user`;
    case 'delete_message':
      return 'Deleted an inbox message';
    case 'update_plan_limits': {
      const before = (d.before ?? {}) as Record<string, number>;
      const after = (d.after ?? {}) as Record<string, number>;
      const show = (n: number) => (n === -1 ? 'unlimited' : n);
      const changes = Object.keys(after).map(
        (k) => `${k.replace('_per_month', '').replace(/_/g, ' ')} ${show(before[k])} → ${show(after[k])}`
      );
      return `Changed ${text(d.plan) ?? ''} plan limits: ${changes.join(', ')}`;
    }
    default:
      return action.replace(/_/g, ' ');
  }
}
