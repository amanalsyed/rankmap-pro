/**
 * Canonical form of a license key: what we store, compare and use as the account password.
 * Must match the clean-up in the extension's LicenseKeyInput.
 */
export function normalizeLicenseKey(value: unknown): string {
  return typeof value === 'string' ? value.replace(/[\s-]/g, '').toUpperCase().slice(0, 200) : '';
}

/** Safe to log: enough to correlate with the dashboard, not enough to use. */
export function maskKey(key: string): string {
  return `${key.slice(0, 4)}…`;
}

/** Keys saved before upper-casing was added kept the case Creem sent, so look up both. */
export function licenseKeyCandidates(value: unknown): string[] {
  const upper = normalizeLicenseKey(value);
  const asTyped = typeof value === 'string' ? value.replace(/[\s-]/g, '').slice(0, 200) : '';
  return [...new Set([upper, asTyped])].filter(Boolean);
}
