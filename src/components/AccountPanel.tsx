import { useMemo, useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { getGoogleOAuthSetup } from '../supabase/google-oauth-setup';
import type { Plan } from '../supabase/types';
import { Section } from '../settings/Section';
import UpgradePlans from './UpgradePlans';
import LicenseKeyInput from './LicenseKeyInput';

function formatPlan(plan: Plan): string {
  if (plan === 'lifetime') return 'Lifetime';
  return plan.charAt(0).toUpperCase() + plan.slice(1);
}

type Meter = [label: string, used: number | undefined, limit: number | undefined];

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <button type="button" className="btn-link" onClick={() => void handleCopy()}>
      {copied ? 'Copied' : `Copy ${label}`}
    </button>
  );
}

export default function AccountPanel() {
  const {
    state,
    loading,
    signingOut,
    error,
    notice,
    status,
    signedIn,
    signOut,
    refresh,
  } = useAuth();

  const [warning, setWarning] = useState('');
  const oauthSetup = useMemo(() => getGoogleOAuthSetup(), []);

  if (loading || !status.configured) {
    return (
      <Section title="Account">
        <p className="empty-note">
          {loading ? 'Loading account…' : 'Cloud sync is not configured for this build.'}
        </p>
      </Section>
    );
  }

  const profile = state.profile;
  const usage = state.usage;
  const showRedirectHelp =
    Boolean(error) &&
    (error.toLowerCase().includes('redirect') ||
      error.toLowerCase().includes('nonce') ||
      error.toLowerCase().includes('authorization page could not be loaded'));

  const meters: Meter[] = usage
    ? [
        ['Lead scans', usage.scans_used, usage.scans_limit],
        ['Quick scans', usage.quick_scans_used, usage.quick_scans_limit],
        ['GBP audits', usage.audits_used, usage.audits_limit],
        ['Deep scan profiles', usage.deep_scans_used, usage.deep_scans_limit],
      ]
    : [];
  // Only the free plan limits these two.
  if ((usage?.enrichment_scans_limit ?? -1) >= 0) {
    meters.push(['Contact lookup scans', usage?.enrichment_scans_used, usage?.enrichment_scans_limit]);
  }
  if ((usage?.csv_exports_limit ?? -1) >= 0) {
    meters.push(['CSV exports', usage?.csv_exports_used, usage?.csv_exports_limit]);
  }

  return (
    <Section
      title="Account"
      hint={
        signedIn
          ? 'Your plan and what you have used this month.'
          : 'You only need a license key for Lifetime access. The free plan works without one.'
      }
    >
      {warning ? (
        <p className="notice is-error" role="alert">
          {warning}
        </p>
      ) : null}

      {!signedIn ? <LicenseKeyInput onWarning={setWarning} onActivated={() => void refresh()} /> : null}

      {signedIn && profile ? (
        <>
          <div className="account-user">
            <span className="count-tile" aria-hidden="true">
              {(profile.email?.[0] ?? profile.license_key?.[0] ?? 'L').toUpperCase()}
            </span>
            <div>
              <strong>{profile.email ?? 'Lifetime license active'}</strong>
              {profile.license_key && profile.plan === 'lifetime' ? (
                <small>
                  License Key: <code>{profile.license_key}</code>
                </small>
              ) : null}
            </div>
            <span className="tag">{formatPlan(profile.plan)} plan</span>
            <button type="button" className="button" onClick={() => void signOut()} disabled={signingOut}>
              {signingOut ? 'Signing out…' : 'Sign out'}
            </button>
          </div>

          {meters.length > 0 ? (
            <dl className="account-usage">
              {meters.map(([label, used = 0, limit = 0]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>
                    {used} <small>{limit < 0 ? 'used, unlimited' : `of ${limit} used`}</small>
                    {limit >= 0 ? (
                      <progress value={Math.min(used, limit)} max={limit || 1} aria-label={label} />
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {profile.plan === 'free' ? (
            <UpgradePlans currentPlan={profile.plan} onWarning={setWarning} onLicenseActivated={() => void refresh()} />
          ) : null}
        </>
      ) : null}

      {notice ? <p className="notice is-success">{notice}</p> : null}

      {error ? (
        <div className="notice is-error">
          <p>{error}</p>
          {showRedirectHelp ? (
            <>
              <code>{oauthSetup.supabaseRedirectUri}</code>
              <CopyButton value={oauthSetup.supabaseRedirectUri} label="redirect URL" />
            </>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}
