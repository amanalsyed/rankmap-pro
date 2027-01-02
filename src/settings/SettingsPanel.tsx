import { useCallback, useRef, useState } from 'react';
import { Section, Toggle } from './Section';
import AccountPanel from '../components/AccountPanel';
import FeedbackModal from '../components/FeedbackModal';
import { useEnrichmentSettings } from '../hooks/useEnrichmentSettings';
import { usePlanCapabilities } from '../hooks/usePlanCapabilities';
import { useWhiteLabelSettings } from '../hooks/useWhiteLabelSettings';
import { upgradeMessage } from '../supabase/plan-capabilities';
import type { EnrichmentPlatformSettings } from './enrichment-settings';
import { enrichmentSearchEnabled } from './enrichment-settings';
import { MAX_LOGO_BYTES } from './white-label-settings';

const PLATFORM_LABELS: Record<keyof EnrichmentPlatformSettings, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  twitter: 'Twitter / X',
  tiktok: 'TikTok',
  email: 'Email & contact',
  owner: 'Owner / decision maker',
  yelp: 'Yelp',
  yellowpages: 'Yellow Pages',
  bbb: 'BBB',
  angi: 'Angi',
  thumbtack: 'Thumbtack',
  manta: 'Manta',
  foursquare: 'Foursquare',
  mapquest: 'MapQuest',
};

export default function SettingsPanel() {
  const enrichment = useEnrichmentSettings();
  const whiteLabel = useWhiteLabelSettings();
  const { capabilities, plan, loading: planLoading } = usePlanCapabilities();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [logoError, setLogoError] = useState('');
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const loading = enrichment.loading || whiteLabel.loading;
  const saving = enrichment.saving || whiteLabel.saving;
  const saved = enrichment.saved || whiteLabel.saved;
  const searchEnrichmentOn = enrichmentSearchEnabled(enrichment.settings);
  const auditEnrichmentLocked = !capabilities.auditEnrichmentEnabled;
  const whiteLabelLocked = !capabilities.whiteLabelEnabled;
  const whiteLabelFieldsEnabled =
    !whiteLabelLocked &&
    (whiteLabel.settings.enabled || whiteLabel.settings.showOnAuditPage);

  const handleSaveAll = () => {
    void Promise.all([enrichment.save(enrichment.settings), whiteLabel.save(whiteLabel.settings)]);
  };

  const saveWhiteLabelPatch = (patch: Partial<typeof whiteLabel.settings>) => {
    void whiteLabel.save({ ...whiteLabel.settings, ...patch });
  };

  const handleLogoChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setLogoError('');
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        setLogoError('Please choose a PNG, JPEG, or WebP image.');
        return;
      }

      if (file.size > MAX_LOGO_BYTES) {
        setLogoError(`Logo must be under ${Math.round(MAX_LOGO_BYTES / 1024)} KB.`);
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (result.startsWith('data:image/')) {
          whiteLabel.updateSettings({ logoDataUrl: result });
        } else {
          setLogoError('Could not read the image file.');
        }
      };
      reader.onerror = () => setLogoError('Could not read the image file.');
      reader.readAsDataURL(file);
    },
    [whiteLabel]
  );

  if (loading) {
    return <p className="empty-note">Loading settings…</p>;
  }

  const brandingField = (
    key: 'agencyName' | 'tagline' | 'contactEmail' | 'contactPhone' | 'website',
    label: string,
    type: string,
    placeholder: string
  ) => (
    <label className="field">
      <span>{label}</span>
      <input
        type={type}
        value={whiteLabel.settings[key]}
        onChange={(e) => whiteLabel.updateSettings({ [key]: e.target.value })}
        placeholder={placeholder}
        disabled={!whiteLabelFieldsEnabled}
      />
    </label>
  );

  return (
    <>
      <AccountPanel />

      <Section
        title="Agency branding"
        hint="Puts your name, logo and contact details on audit reports, so you can send them to prospects."
      >
        {whiteLabelLocked && !planLoading ? <p className="notice">{upgradeMessage('White-label audit PDFs')}</p> : null}

        <Toggle
          label="Show on the audit page"
          hint="Your branding appears at the top of reports you open in the extension."
          checked={whiteLabel.settings.showOnAuditPage}
          onChange={(showOnAuditPage) => saveWhiteLabelPatch({ showOnAuditPage })}
          disabled={whiteLabelLocked}
        />
        <Toggle
          label="Show on audit PDFs"
          hint="Your branding appears at the top of exported PDFs."
          checked={whiteLabel.settings.enabled}
          onChange={(enabled) => saveWhiteLabelPatch({ enabled })}
          disabled={whiteLabelLocked}
        />

        <div className="settings-fields">
          {brandingField('agencyName', 'Agency name', 'text', 'Acme Digital Marketing')}
          {brandingField('tagline', 'Tagline (optional)', 'text', 'Helping local businesses grow online')}
          {brandingField('contactEmail', 'Contact email', 'email', 'hello@agency.com')}
          {brandingField('contactPhone', 'Phone', 'tel', '(555) 123-4567')}
          {brandingField('website', 'Website', 'url', 'https://agency.com')}

          <div className="field">
            <span>Logo (optional)</span>
            <div className="settings-logo">
              {whiteLabel.settings.logoDataUrl ? (
                <img src={whiteLabel.settings.logoDataUrl} alt="Agency logo preview" />
              ) : null}
              <button
                type="button"
                className="button"
                onClick={() => logoInputRef.current?.click()}
                disabled={!whiteLabelFieldsEnabled}
              >
                {whiteLabel.settings.logoDataUrl ? 'Replace' : 'Upload logo'}
              </button>
              {whiteLabel.settings.logoDataUrl ? (
                <button
                  type="button"
                  className="button"
                  onClick={() => whiteLabel.updateSettings({ logoDataUrl: '' })}
                  disabled={!whiteLabelFieldsEnabled}
                >
                  Remove
                </button>
              ) : null}
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-label="Agency logo"
              hidden
              onChange={handleLogoChange}
            />
            <small>PNG, JPEG, or WebP. Max {Math.round(MAX_LOGO_BYTES / 1024)} KB.</small>
            {logoError ? (
              <p className="notice is-error" role="alert">
                {logoError}
              </p>
            ) : null}
          </div>
        </div>
      </Section>

      <Section
        title="Contact lookup"
        hint="Searches Google for emails, social profiles and owner names."
      >
        {plan === 'free' && !planLoading ? (
          <p className="notice is-info">
            The free plan includes contact lookup on one of your 2 monthly lead scans. It covers every lead
            without a website in that scan.
          </p>
        ) : null}
        <Toggle
          label="Look up leads during a scan"
          hint="Runs as soon as a business without a website is found."
          checked={enrichment.settings.enrichDuringScan}
          onChange={(enrichDuringScan) => enrichment.updateSettings({ enrichDuringScan })}
        />
        {auditEnrichmentLocked ? (
          <p className="notice">{upgradeMessage('Contact enrichment after GBP audit')}</p>
        ) : null}
        <Toggle
          label="Look up contacts after an audit"
          hint="Works for any business on Google Maps, including those with a website. The results appear on the audit report."
          checked={enrichment.settings.enrichAfterGbpAudit}
          onChange={(enrichAfterGbpAudit) => enrichment.updateSettings({ enrichAfterGbpAudit })}
          disabled={auditEnrichmentLocked}
        />
      </Section>

      <Section
        title="Where to search"
        hint="Fewer platforms make scans faster and lower the risk of Google asking for a captcha. Used during scans and after audits."
      >
        <div className="settings-platforms">
          {(Object.keys(PLATFORM_LABELS) as (keyof EnrichmentPlatformSettings)[]).map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={enrichment.settings.platforms[key]}
                onChange={() => enrichment.togglePlatform(key)}
                disabled={!searchEnrichmentOn}
              />
              {PLATFORM_LABELS[key]}
            </label>
          ))}
        </div>
      </Section>

      <Section title="Search speed" hint="Slower is safer when Google shows captchas or limits results.">
        <div className="settings-fields">
          <label className="field">
            <span>
              Wait between searches: <output>{enrichment.settings.searchDelayMs / 1000} seconds</output>
            </span>
            <input
              type="range"
              min={400}
              max={3000}
              step={100}
              value={enrichment.settings.searchDelayMs}
              onChange={(e) => enrichment.updateSettings({ searchDelayMs: Number(e.target.value) })}
              disabled={!searchEnrichmentOn}
            />
          </label>

          <label className="field">
            <span>Searches at the same time, for each lead</span>
            <select
              value={enrichment.settings.maxConcurrentSearches}
              onChange={(e) => enrichment.updateSettings({ maxConcurrentSearches: Number(e.target.value) })}
              disabled={!searchEnrichmentOn}
            >
              <option value={1}>1, one by one (recommended)</option>
              <option value={2}>2, moderate</option>
              <option value={3}>3, faster but higher risk</option>
            </select>
          </label>
        </div>
      </Section>

      <Section title="Feedback" hint="Report a bug or ask for a feature. We read every message.">
        <button type="button" className="button" onClick={() => setFeedbackOpen(true)}>
          Send feedback
        </button>
      </Section>

      <footer className="settings-footer">
        <span role="status">{saved && !saving ? 'Your settings are saved.' : ''}</span>
        <button type="button" className="button is-primary" onClick={handleSaveAll} disabled={saving}>
          {saving ? 'Saving…' : 'Save settings'}
        </button>
      </footer>

      {feedbackOpen ? <FeedbackModal onClose={() => setFeedbackOpen(false)} /> : null}
    </>
  );
}
