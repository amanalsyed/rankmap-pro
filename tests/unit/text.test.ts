import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildGbpAudit, mergeLeadIntoSnapshot } from '../../src/audit/scoring';
import { snapshotHasCoreData } from '../../src/audit/types';
import { enrichEmailsWithMx } from '../../src/enrichment/email-validation';
import { extractOwnerInfo } from '../../src/enrichment/search-utils';
import { dailyOpenHours, parseBusinessHours } from '../../src/local-scan/hours-analytics';
import { normalizeBusinessLead } from '../../src/types';
import { csvCell } from '../../src/utils/csv';
import { parseCityList } from '../../src/utils/parse-cities';

const lead = (over = {}) =>
  normalizeBusinessLead({ id: '1', name: 'Acme Plumbing', address: '1 Main St, Miami, FL', category: 'Plumber', ...over } as any);

it.each([
  ['Miami, Florida', ['Miami, Florida']],
  ['Miami, Florida\nTampa, FL', ['Miami, Florida', 'Tampa, FL']],
  ['Miami, Florida; Tampa', ['Miami, Florida', 'Tampa']],
  ['Miami, Tampa, Orlando', ['Miami', 'Tampa', 'Orlando']],
  ['Miami, FL, Tampa, FL', ['Miami, FL', 'Tampa, FL']],
  ['Miami\nmiami\n\n , ', ['Miami']],
  ['', []],
])('cities: %j', (input, expected) => expect(parseCityList(input)).toEqual(expected));

it.each([
  ['=HYPERLINK("http://evil")', `"'=HYPERLINK(""http://evil"")"`],
  ['@SUM(A1)', `"'@SUM(A1)"`],
  ['+cmd|calc', `"'+cmd|calc"`],
  ['+1 305-555-0100', '"+1 305-555-0100"'],
  ['-12.5', '"-12.5"'],
  ['Bob "Ace", Inc', '"Bob ""Ace"", Inc"'],
  [null, '""'],
])('CSV cell: %j', (input, expected) => expect(csvCell(input)).toBe(expected));

describe('opening hours', () => {
  const day = (text: string) => parseBusinessHours(text)[0];
  it.each([
    ['Wednesday, 8 AM–5:30 PM', 9.5],
    ['Monday: 1–5 PM', 4],
    ['Monday, 9 AM–12 PM, 1–5 PM', 8],
    ['Friday, 6 PM–2 AM', 8],
    ['Friday, Open 24 hours', 24],
    ['Sunday, Closed', 0],
  ])('%s', (text, hours) => expect(dailyOpenHours(day(text))).toBe(hours));
});

describe('owner names', () => {
  it('leaves out words after the name', () => {
    expect(extractOwnerInfo('Acme Plumbing in Miami is owned by John Smith since 1999', lead())?.name).toBe('John Smith');
  });
});

describe('email checks', () => {
  afterEach(() => vi.unstubAllGlobals());
  const check = async (address: string, reply: () => unknown) => {
    vi.stubGlobal('fetch', vi.fn(async () => reply()));
    return (await enrichEmailsWithMx([{ address, confidence: 'likely' }]))[0].confidence;
  };
  const dns = (body: unknown) => () => new Response(JSON.stringify(body));

  it('verifies a domain that receives mail and doubts one that does not', async () => {
    expect(await check('a@good.test', dns({ Status: 0, Answer: [{ type: 15, data: '10 mx' }] }))).toBe('verified');
    expect(await check('a@gone.test', dns({ Status: 3 }))).toBe('uncertain');
  });
  it('a failed lookup changes nothing and is not remembered', async () => {
    expect(await check('a@flaky.test', () => { throw new Error('offline'); })).toBe('likely');
    expect(await check('a@flaky.test', () => new Response('', { status: 500 }))).toBe('likely');
    expect(await check('a@flaky.test', dns({ Status: 0, Answer: [{ type: 15, data: '10 mx' }] }))).toBe('verified');
  });
});

describe('audit', () => {
  const rankFinding = (mapsRank: number, hasWebsite = true) => {
    const l = lead({ mapsRank });
    const audit = buildGbpAudit(mergeLeadIntoSnapshot(l, { hasWebsite }), l);
    const label = (list: any[]) => list.some((f) => /rank/i.test(f.label) || /rank|#\d/i.test(f.message));
    return { score: audit.score!, good: label(audit.good), critical: label(audit.critical) };
  };
  it('a better Maps rank never scores lower', () => {
    const [top, middle, low] = [3, 15, 60].map((r) => rankFinding(r));
    expect(top.good).toBe(true);
    expect(top.score).toBeGreaterThanOrEqual(middle.score);
    expect(middle.score).toBeGreaterThanOrEqual(low.score);
    expect(rankFinding(3, false).critical).toBe(true);
  });
  it('knows an empty scrape from a real one', () => {
    expect(snapshotHasCoreData({ name: 'Acme', hasWebsite: false })).toBe(false);
    expect(snapshotHasCoreData({ name: 'Acme', phone: '305' })).toBe(true);
    expect(snapshotHasCoreData(null)).toBe(false);
  });
});
