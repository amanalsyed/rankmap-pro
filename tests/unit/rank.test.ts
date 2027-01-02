import { beforeAll, describe, expect, it, vi } from 'vitest';
import { fakeChrome } from './chrome-storage';

let checkRank: typeof import('../../src/rank-check/rank-search').checkRank;
beforeAll(async () => {
  fakeChrome();
  // Skip the pause between requests, keep the order.
  vi.stubGlobal('setTimeout', ((fn: () => void, ms = 0) => setImmediate(fn, ms)) as any);
  ({ checkRank } = await import('../../src/rank-check/rank-search'));
});

const ids = ['0x1:0xa', '0x1:0xb', '0x1:0xc'];
function google(names: string[]) {
  const entries = names.map((name, i) => {
    const place: unknown[] = Array(100).fill(null);
    place[10] = ids[i];
    place[11] = name;
    place[13] = ['Plumber'];
    return [...Array(14).fill(null), place];
  });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(`)]}'\n${JSON.stringify([[null, [null, ...entries]]])}`)));
}
let n = 0;
const rankOf = async (businessName: string, names: string[], placeId?: string) => {
  google(names);
  const result = await checkRank({ businessName, keyword: `k${n++}`, latitude: 1, longitude: 2, placeId });
  expect(result.error).toBeUndefined();
  return result.rank;
};

describe('rank check', () => {
  const list = ['Miami Plumbing Supply', 'Art', 'Miami Plumbing'];
  it('finds the business by id even when its name differs', async () => {
    expect(await rankOf('Old Name', list, ids[1])).toBe(2);
  });
  it('does not mistake a competitor with a similar name for the business', async () => {
    expect(await rankOf('Miami Plumbing', list)).toBe(3);
    expect(await rankOf('Miami Plumbing', list.slice(0, 2), '0x9:0x9')).toBeNull();
    expect(await rankOf('Smart Art Plumbers', list)).toBeNull();
  });
  it('matches names in other alphabets', async () => {
    expect(await rankOf('Сантехник', ['Электрик', 'Сантехник'])).toBe(2);
  });
  it('reports a rate-limit page as an error, not as "not ranked"', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>unusual traffic</html>'));
    expect(await checkRank({ businessName: 'A', keyword: 'z', latitude: 1, longitude: 2 })).toMatchObject({ error: expect.stringMatching(/rate limit/) });
  });
});
