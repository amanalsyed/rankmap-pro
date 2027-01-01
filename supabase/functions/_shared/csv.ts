/**
 * Quote a CSV cell. Text starting with = + - @ (or a tab/CR) is prefixed with ' so Excel and
 * Google Sheets show it as text instead of running it as a formula: emails and names in exports
 * are typed by users.
 */
export function escapeCsv(value: unknown): string {
  let s = value == null ? '' : String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
