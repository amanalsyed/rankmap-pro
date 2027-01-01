import type { BusinessLead } from '../types';
import { consumeCsvExportQuota, getCachedUserState } from '../supabase/auth';
import { capabilitiesFromUsage, upgradeMessage } from '../supabase/plan-capabilities';
import { formatMapsRank } from '../types';
import {
  formatEmailConfidence,
  bestEmailConfidence,
  getEmailAddresses,
} from '../enrichment/email-validation';
import { logActivity } from '../supabase/activity';
import { CSV_BOM, csvCell } from './csv';
import { computeOpportunityScore, formatOpportunityTier } from './opportunity-score';
import { saveFile } from './save-file';

export function exportLeadsToCsv(leads: BusinessLead[]): string {
  const headers = [
    'Business Name',
    'Category',
    'Address',
    'Scan City',
    'Phone',
    'Rating',
    'Reviews',
    'Google Maps URL',
    'Google Maps Rank',
    'Opportunity Score',
    'Opportunity Tier',
    'Emails',
    'Best Email Confidence',
    'Email Details',
    'Email Source',
    'Facebook',
    'Facebook Source',
    'Instagram',
    'Instagram Source',
    'LinkedIn',
    'LinkedIn Source',
    'Twitter',
    'Twitter Source',
    'TikTok',
    'TikTok Source',
    'Yelp',
    'Yelp Source',
    'Yellow Pages',
    'Yellow Pages Source',
    'BBB',
    'BBB Source',
    'Angi',
    'Angi Source',
    'Thumbtack',
    'Thumbtack Source',
    'Manta',
    'Manta Source',
    'Foursquare',
    'Foursquare Source',
    'MapQuest',
    'MapQuest Source',
    'Owner Name',
    'Owner Title',
    'Owner LinkedIn',
    'Owner Source',
    'Enrichment Status',
    'GBP Score',
    'GBP Audit Date',
    'GBP Critical Issues',
    'GBP Needs Improvement',
    'GBP Good',
    'Website Opportunity',
  ];

  const rows = leads.map((lead) => {
    const opportunity = computeOpportunityScore(lead);
    return [
      lead.name,
      lead.category,
      lead.address,
      lead.scanCity ?? '',
      lead.phone,
      lead.rating,
      lead.reviews,
      lead.mapsUrl,
      formatMapsRank(lead.mapsRank),
      String(opportunity.total),
      formatOpportunityTier(opportunity.tier),
      getEmailAddresses(lead.emails).join('; '),
      bestEmailConfidence(lead.emails)
        ? formatEmailConfidence(bestEmailConfidence(lead.emails)!)
        : '',
      (lead.emails ?? [])
        .map((entry) => `${entry.address} (${formatEmailConfidence(entry.confidence)})`)
        .join('; '),
      lead.emailSources,
      lead.facebook,
      lead.facebookSource,
      lead.instagram,
      lead.instagramSource,
      lead.linkedin,
      lead.linkedinSource,
      lead.twitter,
      lead.twitterSource,
      lead.tiktok,
      lead.tiktokSource,
      lead.yelp,
      lead.yelpSource,
      lead.yellowpages,
      lead.yellowpagesSource,
      lead.bbb,
      lead.bbbSource,
      lead.angi,
      lead.angiSource,
      lead.thumbtack,
      lead.thumbtackSource,
      lead.manta,
      lead.mantaSource,
      lead.foursquare,
      lead.foursquareSource,
      lead.mapquest,
      lead.mapquestSource,
      lead.ownerName,
      lead.ownerTitle,
      lead.ownerLinkedIn,
      lead.ownerSource,
      lead.enrichmentStatus,
      lead.gbpAudit?.score != null ? String(lead.gbpAudit.score) : '',
      lead.gbpAudit?.auditedAt ?? '',
      (lead.gbpAudit?.critical ?? []).map((f) => f.message).join('; '),
      (lead.gbpAudit?.needsImprovement ?? []).map((f) => f.message).join('; '),
      (lead.gbpAudit?.good ?? []).map((f) => f.message).join('; '),
      lead.gbpAudit?.snapshot?.hasWebsite === false ? 'Yes — No website on GBP' : '',
    ]
      .map(csvCell)
      .join(',');
  });

  return [headers.map(csvCell).join(','), ...rows].join('\n');
}

/** Id of the user whose last export was charged but cancelled in the Save dialog. */
const UNUSED_EXPORT_KEY = 'unusedCsvExport';

export async function downloadCsv(
  leads: BusinessLead[],
  filename = 'no-website-leads.csv'
): Promise<{ ok: boolean; error?: string }> {
  if (leads.length === 0) return { ok: false, error: 'No leads to export.' };

  const cached = await getCachedUserState();
  const plan = cached.profile?.plan ?? 'free';
  const caps = capabilitiesFromUsage(cached.usage as Record<string, unknown> | null, plan);

  if (!caps.csvExportEnabled) {
    return { ok: false, error: upgradeMessage('CSV export') };
  }

  const userId = cached.profile?.id;
  const unused = (await chrome.storage.local.get(UNUSED_EXPORT_KEY))[UNUSED_EXPORT_KEY];
  if (!userId || unused !== userId) {
    const quota = await consumeCsvExportQuota();
    if (!quota.allowed) {
      return { ok: false, error: quota.message };
    }
  }

  let exportLeads = leads;
  if (caps.csvExportMaxRows > 0 && leads.length > caps.csvExportMaxRows) {
    exportLeads = leads.slice(0, caps.csvExportMaxRows);
  }

  const saved = await saveFile(CSV_BOM + exportLeadsToCsv(exportLeads), filename, 'text/csv;charset=utf-8');
  if (!saved) {
    await chrome.storage.local.set({ [UNUSED_EXPORT_KEY]: userId });
    return { ok: false };
  }
  await chrome.storage.local.remove(UNUSED_EXPORT_KEY);
  void logActivity('csv_export', { rows: exportLeads.length });
  return { ok: true };
}
