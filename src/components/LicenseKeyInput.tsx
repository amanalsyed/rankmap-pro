/**
 * License Key Input Component
 * UI for entering and activating a license key
 */

import React, { useState } from 'react';
import { useLicenseKey } from '../hooks/useLicenseKey';

export const CREEM_CHECKOUT_URL = 'https://www.creem.io/payment/prod_3Jo8Eof8Rme7XdxHktib8h';

interface LicenseKeyInputProps {
  onSuccess?: () => void;
  onActivated?: () => void;
  onCancel?: () => void;
  /** This form is often gone by the time activation finishes, so the parent shows warnings. */
  onWarning?: (warning: string) => void;
}

export default function LicenseKeyInput({ onSuccess, onActivated, onCancel, onWarning }: LicenseKeyInputProps) {
  const [licenseKey, setLicenseKey] = useState('');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  
  const { activate, isActivating: isLoading } = useLicenseKey();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);

    if (!licenseKey.trim()) {
      setMessage({ type: 'error', text: 'Please enter a license key' });
      return;
    }

    // Clean up the key (remove spaces, dashes, convert to uppercase)
    const cleanKey = licenseKey.trim().replace(/[\s-]/g, '').toUpperCase();

    const result = await activate(cleanKey);

    if (result.success) {
      if (result.warning) onWarning?.(result.warning);
      setMessage({
        type: 'success',
        text: 'License activated. Signing you in…',
      });
      setTimeout(() => {
        onSuccess?.();
        onActivated?.();
      }, 1500);
    } else {
      setMessage({ type: 'error', text: result.error || 'Activation failed' });
    }
  };

  return (
    <form className="license-form" onSubmit={handleSubmit}>
      <label className="field" htmlFor="license-key">
        <span>License key</span>
        <input
          id="license-key"
          type="text"
          value={licenseKey}
          onChange={(e) => setLicenseKey(e.target.value)}
          placeholder="XXXX-XXXX-XXXX-XXXX"
          autoComplete="off"
          spellCheck={false}
          disabled={isLoading}
        />
      </label>
      <button type="submit" className="button is-primary" disabled={isLoading || !licenseKey.trim()}>
        {isLoading ? 'Activating…' : 'Activate'}
      </button>
      {onCancel ? (
        <button type="button" className="button" onClick={onCancel} disabled={isLoading}>
          Cancel
        </button>
      ) : null}

      {message ? (
        <p className={`notice is-${message.type}`} role="status">
          {message.text}
        </p>
      ) : null}

      <p className="license-buy">
        No license key yet?{' '}
        <a href={CREEM_CHECKOUT_URL} target="_blank" rel="noopener noreferrer">
          Buy RankMap Pro
        </a>
      </p>
    </form>
  );
}
