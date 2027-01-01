import { buildGbpAudit, mergeLeadIntoSnapshot } from '../audit/scoring';

import { emptyGbpAudit } from '../audit/types';

import type { GbpProfileSnapshot } from '../audit/types';

import { emptyContactFields, normalizeBusinessLead, type BusinessLead } from '../types';

import { prepareAuditTabAndScrape } from './audit-tab';
import { isAuditablePlaceUrl, normalizeMapsAuditUrl } from './maps-url';
import { normalizeStandalonePlaceId } from './place-id';
import { closeHarvestTab, harvestSearchProfileFields } from './search-profile-harvest';
import { triggerAuditEnrichment } from './audit-enrichment-hook';
import {
  appendAuditHistory,
  getStandaloneEntry,
  mutateGbpAuditStore,
  readGbpAuditStore,
  upsertStandaloneEntry,
} from './store';
import type { StandaloneGbpAuditEntry, StandaloneGbpAuditRequest } from './types';
import {
  enqueueAuditQueueItem,
  markAuditQueueFinished,
  markAuditQueueRunning,
} from './audit-queue-state';
import { handleAuditQueueItemComplete } from './audit-notifications';
import { createWorkerTab } from '../utils/tabs';

const standaloneAuditTab = createWorkerTab('standalone-audit');
const deepScanTab = createWorkerTab('deep-scan');

let standaloneAuditQueue: Array<{
  request: StandaloneGbpAuditRequest;
  sourceTabId?: number;
  openWhenDone: boolean;
}> = [];

let standaloneAuditing = false;
let runningPlaceId: string | null = null;

/** What queueStandaloneGbpAudit would do with this request, so quota is only used for new work. */
export function standaloneAuditStatus(request: StandaloneGbpAuditRequest | undefined): 'invalid' | 'queued' | 'new' {
  const placeId = normalizeStandalonePlaceId(request?.placeId ?? '');
  if (!request?.name || !placeId || !normalizeMapsAuditUrl(request.mapsUrl, placeId)) return 'invalid';
  const queued = standaloneAuditQueue.some((item) => item.request.placeId === placeId);
  return queued || runningPlaceId === placeId ? 'queued' : 'new';
}



function stubLeadFromRequest(req: StandaloneGbpAuditRequest): BusinessLead {

  return normalizeBusinessLead({

    id: req.placeId,

    name: req.name,

    mapsUrl: normalizeMapsAuditUrl(req.mapsUrl, req.placeId),

    category: req.category ?? '',

    address: req.address ?? '',

    phone: req.phone ?? '',

    rating: req.rating ?? '',

    reviews: req.reviews ?? '',

    mapsRank: null,

    hasWebsite: false,

    ...emptyContactFields(),

  });

}



export { openStandaloneAuditPage, standaloneAuditPageUrl } from './open-audit';

function absoluteMapsUrl(mapsUrl: string): string {
  return mapsUrl.startsWith('http')
    ? mapsUrl
    : `https://www.google.com${mapsUrl.startsWith('/') ? '' : '/'}${mapsUrl}`;
}

function notifyAuditDone(
  placeId: string,
  score: number | null,
  status: string,
  sourceTabId?: number,
  auditedAt?: string
): void {
  const payload = { type: 'STANDALONE_GBP_AUDIT_DONE', placeId, score, status, auditedAt };

  if (sourceTabId) {

    chrome.tabs.sendMessage(sourceTabId, payload).catch(() => {});

  }

  chrome.runtime.sendMessage(payload).catch(() => {});

}



function snapshotHasCoreData(snapshot: Partial<GbpProfileSnapshot> | null | undefined): boolean {

  if (!snapshot?.name) return false;

  let signals = 0;

  if (snapshot.hasWebsite && snapshot.website) signals++;

  if (snapshot.address && snapshot.address.length > 12) signals++;

  if (snapshot.hours) signals++;

  if (snapshot.phone) signals++;

  if (snapshot.plusCode) signals++;

  if ((snapshot.attributes?.length ?? 0) > 0) signals++;

  if (snapshot.primaryCategory) signals++;

  return signals >= 1;

}



export function queueStandaloneGbpAudit(
  request: StandaloneGbpAuditRequest,
  openWhenDone = false,
  sourceTabId?: number
): boolean {
  const cleanPlaceId = normalizeStandalonePlaceId(request.placeId);
  if (!cleanPlaceId) {
    notifyAuditDone(request.placeId, null, 'error', sourceTabId);
    return false;
  }

  const mapsUrl = normalizeMapsAuditUrl(request.mapsUrl, cleanPlaceId);
  const normalized = { ...request, placeId: cleanPlaceId, mapsUrl };
  if (!mapsUrl) {
    notifyAuditDone(cleanPlaceId, null, 'error', sourceTabId);
    return false;
  }

  const alreadyQueued = standaloneAuditQueue.some((item) => item.request.placeId === normalized.placeId);
  if (alreadyQueued) {
    notifyAuditDone(cleanPlaceId, null, 'running', sourceTabId);
    return true;
  }

  enqueueAuditQueueItem({
    key: normalized.placeId,
    kind: 'standalone',
    name: normalized.name,
    openWhenDone,
  });

  standaloneAuditQueue.push({ request: normalized, sourceTabId, openWhenDone });
  void runStandaloneAuditQueue();
  return true;
}

let deepScanIdleTimer: ReturnType<typeof setTimeout> | undefined;

/** Listings are scraped one request at a time, so there is no "last one" to close it after. */
function closeDeepScanTabWhenIdle(): void {
  clearTimeout(deepScanIdleTimer);
  deepScanIdleTimer = setTimeout(() => void deepScanTab.close(), 25_000);
}

/**
 * Deep Scan place-page scrape — uses its own background tab so it never races the
 * GBP Audit button tab or waits behind the standalone audit queue.
 * Uses the same approach as regular GBP audit (no tab activation needed).
 */
export async function scrapePlaceForDeepScan(
  request: StandaloneGbpAuditRequest
): Promise<Partial<GbpProfileSnapshot> | null> {
  const cleanPlaceId = normalizeStandalonePlaceId(request.placeId) ?? request.placeId;
  const mapsUrl = normalizeMapsAuditUrl(request.mapsUrl, cleanPlaceId);
  if (!mapsUrl || !isAuditablePlaceUrl(mapsUrl)) return null;

  const lead = stubLeadFromRequest({ ...request, placeId: cleanPlaceId, mapsUrl });
  const tabId = await deepScanTab.open(absoluteMapsUrl(lead.mapsUrl));
  if (!tabId) return null;

  // Scrape in background tab (same as regular GBP audit - no activation needed)
  closeDeepScanTabWhenIdle();
  let result = await prepareAuditTabAndScrape(tabId, lead);
  let snapshot = result.snapshot;

  // Retry once if hours are missing
  if (!snapshot?.hours?.trim()) {
    await new Promise((resolve) => setTimeout(resolve, 1200));
    result = await prepareAuditTabAndScrape(tabId, lead);
    snapshot = result.snapshot ?? snapshot;
  }

  closeDeepScanTabWhenIdle();
  return snapshot;
}

export async function runStandaloneAuditQueue(): Promise<void> {
  if (standaloneAuditing) return;
  standaloneAuditing = true;

  try {
    for (let item = standaloneAuditQueue.shift(); item; item = standaloneAuditQueue.shift()) {
      const { placeId } = item.request;
      runningPlaceId = placeId;
      try {
        await runStandaloneGbpAudit(item.request, item.openWhenDone, item.sourceTabId);
      } catch (err) {
        console.error('[NWF] Standalone GBP audit failed:', err);
        await failStandaloneAudits('The audit failed. Try again.', placeId).catch(() => {});
        markAuditQueueFinished({ key: placeId, kind: 'standalone', status: 'error', score: null });
        notifyAuditDone(placeId, null, 'error', item.sourceTabId);
      }
    }
    await standaloneAuditTab.close();
    await closeHarvestTab();
  } finally {
    runningPlaceId = null;
    standaloneAuditing = false;
  }
  if (standaloneAuditQueue.length > 0) void runStandaloneAuditQueue();
}

async function failStandaloneAudits(errorMessage: string, placeId?: string): Promise<void> {
  const failed = (entry: StandaloneGbpAuditEntry) =>
    entry.audit.status === 'running' && (!placeId || entry.placeId === placeId);
  const { entries } = await readGbpAuditStore();
  if (!Object.values(entries).some(failed)) return;
  await mutateGbpAuditStore((store) => {
    for (const entry of Object.values(store.entries)) {
      if (failed(entry)) entry.audit = { ...entry.audit, status: 'error', errorMessage };
    }
  });
}

/** The queue lives in memory, so after a worker restart nothing marked "running" still is. */
export const failInterruptedStandaloneAudits = (errorMessage: string) => failStandaloneAudits(errorMessage);

async function runStandaloneGbpAudit(
  request: StandaloneGbpAuditRequest,
  openWhenDone: boolean,
  sourceTabId?: number
): Promise<void> {
  markAuditQueueRunning(request.placeId, 'standalone');
  const lead = stubLeadFromRequest(request);

  const runningAudit = {

    ...emptyGbpAudit(),

    status: 'running' as const,

    auditedAt: new Date().toISOString(),

  };



  await upsertStandaloneEntry({

    placeId: request.placeId,

    name: request.name,

    mapsUrl: lead.mapsUrl,

    audit: runningAudit,

    auditedAt: runningAudit.auditedAt,

    ...emptyContactFields(),

  });



  notifyAuditDone(request.placeId, null, 'running', sourceTabId);



  let snapshotPartial: Partial<GbpProfileSnapshot> | null = null;

  let errorMessage = '';



  const tabId = await standaloneAuditTab.open(absoluteMapsUrl(lead.mapsUrl));

  if (tabId) {

    const result = await prepareAuditTabAndScrape(tabId, lead);

    snapshotPartial = result.snapshot;

    errorMessage = result.errorMessage;



    if (!snapshotHasCoreData(snapshotPartial)) {

      errorMessage = errorMessage || 'Could not scrape GBP panel from Maps.';

    }

  } else {

    errorMessage = 'Could not open Google Maps for audit.';

  }

  // Maps carries neither services nor service areas; only Search's place viewer does.
  {
    const fields = await harvestSearchProfileFields(
      snapshotPartial?.name || request.name,
      snapshotPartial?.address || request.address || '',
      request.kgMid ?? null
    );
    if (fields) {
      snapshotPartial = {
        ...(snapshotPartial ?? {}),
        services: fields.services.length
          ? fields.services
          : snapshotPartial?.services ?? [],
        serviceAreas: fields.serviceAreas,
      };
    }
  }



  const snapshot = mergeLeadIntoSnapshot(lead, {

    ...(snapshotPartial ?? {}),

    hasWebsite: snapshotPartial?.hasWebsite ?? false,

  });

  const audit = buildGbpAudit(snapshot, lead);

  if (errorMessage && !snapshotHasCoreData(snapshotPartial)) {

    audit.status = 'done';

    audit.errorMessage = errorMessage;

  }



  const auditedAt = new Date().toISOString();
  const existingEntry = await getStandaloneEntry(request.placeId);

  const savedEntry = {
    placeId: request.placeId,
    name: snapshot.name || request.name,
    mapsUrl: lead.mapsUrl,
    audit,
    auditedAt,
    emails: existingEntry?.emails ?? [],
    facebook: existingEntry?.facebook ?? '',
    instagram: existingEntry?.instagram ?? '',
    linkedin: existingEntry?.linkedin ?? '',
    twitter: existingEntry?.twitter ?? '',
    youtube: existingEntry?.youtube ?? '',
    tiktok: existingEntry?.tiktok ?? '',
    yelp: existingEntry?.yelp ?? '',
    yellowpages: existingEntry?.yellowpages ?? '',
    bbb: existingEntry?.bbb ?? '',
    angi: existingEntry?.angi ?? '',
    thumbtack: existingEntry?.thumbtack ?? '',
    manta: existingEntry?.manta ?? '',
    foursquare: existingEntry?.foursquare ?? '',
    mapquest: existingEntry?.mapquest ?? '',
    otherSocial: existingEntry?.otherSocial ?? [],
    ownerName: existingEntry?.ownerName ?? '',
    ownerTitle: existingEntry?.ownerTitle ?? '',
    ownerLinkedIn: existingEntry?.ownerLinkedIn ?? '',
    ownerSource: existingEntry?.ownerSource ?? '',
    facebookSource: existingEntry?.facebookSource ?? '',
    instagramSource: existingEntry?.instagramSource ?? '',
    linkedinSource: existingEntry?.linkedinSource ?? '',
    twitterSource: existingEntry?.twitterSource ?? '',
    tiktokSource: existingEntry?.tiktokSource ?? '',
    yelpSource: existingEntry?.yelpSource ?? '',
    yellowpagesSource: existingEntry?.yellowpagesSource ?? '',
    bbbSource: existingEntry?.bbbSource ?? '',
    angiSource: existingEntry?.angiSource ?? '',
    thumbtackSource: existingEntry?.thumbtackSource ?? '',
    mantaSource: existingEntry?.mantaSource ?? '',
    foursquareSource: existingEntry?.foursquareSource ?? '',
    mapquestSource: existingEntry?.mapquestSource ?? '',
    emailSources: existingEntry?.emailSources ?? '',
    enrichmentStatus: existingEntry?.enrichmentStatus ?? 'pending',
  };

  await upsertStandaloneEntry(savedEntry);

  if (audit.status === 'done') {
    await appendAuditHistory(savedEntry, 'standalone');
  }



  notifyAuditDone(request.placeId, audit.score, audit.status, sourceTabId, auditedAt);

  if (audit.status === 'done') {
    triggerAuditEnrichment(
      normalizeBusinessLead({
        id: request.placeId,
        name: snapshot.name || request.name,
        mapsUrl: lead.mapsUrl,
        category: snapshot.primaryCategory ?? request.category ?? '',
        address: snapshot.address ?? request.address ?? '',
        phone: snapshot.phone ?? request.phone ?? '',
        rating: request.rating ?? '',
        reviews: request.reviews ?? '',
        mapsRank: null,
        hasWebsite: false,
        ...emptyContactFields(),
      })
    );
  }

  const queueItem = markAuditQueueFinished({
    key: request.placeId,
    kind: 'standalone',
    status: audit.status === 'done' ? 'done' : 'error',
    score: audit.score,
  });
  if (queueItem) {
    queueItem.openWhenDone = openWhenDone;
    await handleAuditQueueItemComplete(queueItem);
  }
}
