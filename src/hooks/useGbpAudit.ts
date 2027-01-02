import { useCallback, useEffect, useRef, useState } from 'react';

export function useGbpAudit() {
  const [auditingId, setAuditingId] = useState<string | null>(null);
  const [auditError, setAuditError] = useState<string | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const handleAuditGbp = useCallback(async (leadId: string, openWhenDone = false) => {
    window.clearTimeout(timer.current);
    setAuditingId(leadId);
    setAuditError(null);
    try {
      const response = await chrome.runtime.sendMessage({ type: 'AUDIT_GBP', leadId, openWhenDone });
      if (!response?.ok) setAuditError(response?.error || 'Failed to start audit');
    } catch {
      setAuditError('Failed to start audit');
    }
    timer.current = window.setTimeout(() => {
      setAuditingId(null);
      setAuditError(null);
    }, 8000);
  }, []);

  const handleRefreshAudit = useCallback((leadId: string) => handleAuditGbp(leadId), [handleAuditGbp]);

  const handleViewAudit = useCallback(async (leadId: string) => {
    await chrome.runtime.sendMessage({ type: 'OPEN_AUDIT', leadId });
  }, []);

  return { auditingId, auditError, handleAuditGbp, handleRefreshAudit, handleViewAudit };
}
