import { useState } from 'react';
import type { Plan } from '../supabase/types';
import Icon from './Icon';
import LicenseKeyInput, { CREEM_CHECKOUT_URL } from './LicenseKeyInput';

interface UpgradePlansProps {
  currentPlan: Plan;
  onLicenseActivated?: () => void;
  onWarning?: (warning: string) => void;
}

const LIFETIME_PRICE = '$9';
const LIFETIME_COMPARE_AT = '$19';
const LIFETIME_DISCOUNT = '50% off';
const MONEY_BACK_GUARANTEE = '14-day money-back guarantee, no questions asked.';

const FREE_FEATURES = [
  '2 lead scans / month',
  '3 GBP audits / month',
  '3 quick Local Scans / month',
  '3 deep scan profiles / month',
  'Single-city scans (up to 100 results)',
  'Enrichment on 1 scan / month',
  '1 CSV export / month',
  '1 rank-check pin',
];

const LIFETIME_FEATURES = [
  'Unlimited lead scans, GBP audits & deep profiles',
  'Unlimited quick Local Scans & CSV exports',
  'Batch scan up to 99 cities (999 results per scan)',
  'Full enrichment on every scan + post-audit enrichment',
  '99-pin rank check',
  'White-label audit PDFs',
];

export default function UpgradePlans({ currentPlan, onLicenseActivated, onWarning }: UpgradePlansProps) {
  const [showLicenseInput, setShowLicenseInput] = useState(false);

  const handlePurchase = () => {
    // Open Creem.io checkout page
    window.open(CREEM_CHECKOUT_URL, '_blank', 'noopener,noreferrer');
  };

  const handleLicenseSuccess = () => {
    setShowLicenseInput(false);
    onLicenseActivated?.();
  };

  if (showLicenseInput) {
    return (
      <div id="upgrade">
        <LicenseKeyInput onWarning={onWarning}
          onSuccess={handleLicenseSuccess}
          onCancel={() => setShowLicenseInput(false)}
        />
      </div>
    );
  }

  return (
    <div className="plans" id="upgrade">
      <article>
        <header>
          <h3>Free</h3>
          <strong>$0</strong>
        </header>
        <FeatureList items={FREE_FEATURES} />
        {currentPlan === 'free' ? <span className="tag is-quiet">Current plan</span> : null}
      </article>

      <article className="is-featured">
        <header>
          <h3>
            Lifetime Pro <span className="tag">{LIFETIME_DISCOUNT}</span>
          </h3>
          <strong>
            {LIFETIME_PRICE} <s>{LIFETIME_COMPARE_AT}</s>
          </strong>
          <p>One payment, no subscription.</p>
        </header>
        <FeatureList items={LIFETIME_FEATURES} />
        {currentPlan === 'lifetime' ? (
          <span className="tag is-good">Activated</span>
        ) : (
          <>
            <div className="plan-actions">
              <button type="button" className="button is-primary" onClick={handlePurchase}>
                Buy for {LIFETIME_PRICE}
              </button>
              <button type="button" className="button" onClick={() => setShowLicenseInput(true)}>
                I have a license key
              </button>
            </div>
            <small>{MONEY_BACK_GUARANTEE} Payments processed by Creem.io.</small>
          </>
        )}
      </article>
    </div>
  );
}

function FeatureList({ items }: { items: string[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>
          <Icon name="check" size={15} />
          {item}
        </li>
      ))}
    </ul>
  );
}
