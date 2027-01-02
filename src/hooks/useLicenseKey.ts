import { useState } from 'react';
import { getSupabase } from '../supabase/client';
import { activateLicense, type LicenseActivationResult } from '../supabase/license';

export function useLicenseKey() {
  const [isActivating, setIsActivating] = useState(false);

  const activate = async (licenseKey: string): Promise<LicenseActivationResult> => {
    const client = getSupabase();
    if (!client) return { success: false, error: 'Supabase is not configured' };

    setIsActivating(true);
    try {
      const result = await activateLicense(client, licenseKey);
      if (result.success) await chrome.runtime.sendMessage({ type: 'AUTH_REFRESH_STATE' }).catch(() => {});
      return result;
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Activation failed' };
    } finally {
      setIsActivating(false);
    }
  };

  return { activate, isActivating };
}
