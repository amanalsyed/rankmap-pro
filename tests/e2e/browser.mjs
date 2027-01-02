// Loads the real built extension in real Chromium. Google is a small fake site with the same
// markup hooks our scrapers use, and Supabase is the local stack. Every other host fails to
// resolve, so a test can't reach Google, Supabase or any other live service.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ANON_KEY, listen, startStack } from '../backend/stack.mjs';

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SUPABASE_HOST = 'local-test.supabase.co';
const { chromium } = createRequire(import.meta.url)('playwright');

export function buildExtension() {
  const outDir = mkdtempSync(path.join(tmpdir(), 'rankmap-ext-'));
  execFileSync(path.join(repo, 'node_modules/.bin/vite'), ['build', '--outDir', outDir, '--emptyOutDir'], {
    cwd: repo,
    stdio: 'pipe',
    env: {
      ...process.env,
      NODE_ENV: 'production',
      VITE_SUPABASE_URL: `https://${SUPABASE_HOST}`,
      VITE_SUPABASE_ANON_KEY: ANON_KEY,
    },
  });
  return outDir;
}

function makeCert(dir) {
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=test',
    '-keyout', `${dir}/key.pem`, '-out', `${dir}/cert.pem`], { stdio: 'ignore' });
  return { key: readFileSync(`${dir}/key.pem`), cert: readFileSync(`${dir}/cert.pem`) };
}

const hex = (n) => `0x${(n + 0x1000).toString(16)}:0x${(n + 0x2000).toString(16)}`;
const html = (body, head = '') => `<!doctype html><html><head><title>test</title>${head}</head><body>${body}</body></html>`;

/** One listing. Every third business has a website on its card; every fourth only in its panel. */
export const business = (city, i) => ({
  i,
  name: `${city.split(',')[0]} Plumbing ${String.fromCharCode(65 + (i % 26))}${i}`,
  cardWebsite: i % 3 === 0,
  panelWebsite: i % 4 === 0,
  address: `${100 + i} Main Street, ${city}`,
  phone: `(305) 555-0${100 + i}`,
});
export const isLead = (b) => !b.cardWebsite && !b.panelWebsite;

function placeHref(city, b) {
  const n = [...city].reduce((a, c) => a + c.charCodeAt(0), 0) * 1000 + b.i;
  return `https://www.google.com/maps/place/${encodeURIComponent(b.name)}/data=!4m7!3m6!1s${hex(n)}!8m2!3d25.${700000 + b.i}!4d-80.${200000 + b.i}!16s`;
}
const panel = (b) => `
  <h1 class="DUwDvf">${b.name}</h1>
  <button data-item-id="address" aria-label="Address: ${b.address}"><div class="Io6YTe">${b.address}</div></button>
  <button data-item-id="phone:tel:${b.phone}" aria-label="Phone: ${b.phone}"><div class="Io6YTe">${b.phone}</div></button>
  <button class="DkEaL" jsaction="category">Plumber</button>
  <div class="F7nice"><span aria-hidden="true">4.5</span><span aria-label="4.5 stars"></span><span aria-label="120 reviews">(120)</span></div>
  ${b.panelWebsite ? '<a data-item-id="authority" href="https://biz.example/" aria-label="Website: biz.example">biz.example</a>' : ''}${hours(b)}${tabs}`;

/** What Google's page data says about a listing. Each has its own category and ids. */
export const listingData = (hexFid) => {
  const n = Number(BigInt(hexFid.split(':')[1])) - 0x2000;
  return { category: `Category ${n % 1000}`, profileId: `1${String(n).padStart(17, '0')}`, mid: `/g/biz${n}` };
};
function placeData(hexFid) {
  const { category, profileId, mid } = listingData(hexFid);
  const inner = Array(230).fill(null);
  inner[10] = hexFid;
  inner[13] = [category, 'Contractor'];
  inner[89] = mid;
  inner[227] = [[null, null, null, mid, null, profileId]];
  return [[null, inner]];
}
/** One place in the ranked list that a rank check reads. */
function rankEntry(city, b) {
  const place = Array(90).fill(null);
  place[2] = b.address.split(', ');
  place[4] = Array(7).fill(null).concat(4.5);
  place[9] = [null, null, 25.7 + b.i / 1000, -80.2];
  place[10] = placeHref(city, b).match(/0x\w+:0x\w+/)[0];
  place[11] = b.name;
  place[13] = ['Plumber'];
  return [...Array(14).fill(null), place];
}
const tabs = `<button role="tab" aria-selected="true" aria-label="Overview">Overview</button>
  <button role="tab" aria-selected="false" aria-label="About">About</button>
  <div role="region" aria-label="About this business"><div class="iP2t7d"><h2 class="iL3Qke">Payments</h2><ul class="ZQ6we">
  <li class="hpLkke"><span aria-label="Accepts Visa">Visa</span></li><li class="hpLkke"><span aria-label="Accepts Cash">Cash</span></li>
  <li class="hpLkke"><span aria-label="Accepts Checks">Checks</span></li></ul></div></div>`;
const tabScript = `document.addEventListener('click', (e) => {
  const tab = e.target.closest('[role=tab]');
  if (tab) for (const t of document.querySelectorAll('[role=tab]')) t.setAttribute('aria-selected', String(t === tab));
});`;
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const hours = (b) => `<div class="OqCZI" style="height:20px">${days
  .map((d) => `<button jsaction="openhours.copy" data-value="${d}, ${(b.i % 9) + 1} AM–5 PM">${d}</button>`)
  .join('')}</div>`;

function mapsSearchPage(query, count) {
  const city = query.split(/ in | near /i)[1] ?? query;
  const list = Array.from({ length: count }, (_, i) => business(city, i + 1));
  const cards = list
    .map(
      (b) => `<div class="Nv2PK" data-i="${b.i}" style="height:90px">
        <a class="hfpxzc" href="${placeHref(city, b)}" aria-label="${b.name}"></a>
        <div class="qBF1Pd fontHeadlineSmall">${b.name}</div>
        <span role="img" aria-label="4.${b.i % 10} stars 1${b.i} Reviews" class="ZkP5Je"><span class="MW4etd">4.${b.i % 10}</span><span class="UY7F9">(1${b.i})</span></span>
        <div class="W4Efsd"><div class="W4Efsd"><span>Plumber</span><span> · </span><span>${100 + b.i} Main St</span></div></div>
        ${b.cardWebsite ? '<a data-value="Website" href="https://biz.example/">Website</a>' : ''}
      </div>`
    )
    .join('');
  return html(`
    <div role="main"><div role="feed" aria-label="Results for ${query}" style="height:600px;overflow:auto">${cards}</div></div>
    <div role="main" id="detail"></div>
    <script>
      window.APP_INITIALIZATION_STATE = ${JSON.stringify(list.map((b) => placeData(placeHref(city, b).match(/0x\w+:0x\w+/)[0])))};
      const panels = ${JSON.stringify(Object.fromEntries(list.map((b) => [b.i, panel(b)])))};
      document.addEventListener('click', (e) => {
        const card = e.target.closest('.Nv2PK');
        if (!card) return;
        e.preventDefault();
        document.getElementById('detail').innerHTML = panels[card.dataset.i];
        history.pushState({}, '', card.querySelector('a.hfpxzc').href); // as Maps does
      });
      ${tabScript}
    </script>`);
}

export async function launch({ extensionDir, listings = 8 }) {
  const dir = mkdtempSync(path.join(tmpdir(), 'rankmap-e2e-'));
  const tls = makeCert(dir);
  const stack = await startStack({ tls });
  const google = { requests: [], listings, delayMs: 0, empty: new Set() };

  const site = await listen(async (req, res) => {
    const url = new URL(req.url, 'https://www.google.com');
    google.requests.push(url.href);
    if (google.delayMs) await new Promise((r) => setTimeout(r, google.delayMs));
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    if (url.pathname.startsWith('/maps/search/')) {
      const query = decodeURIComponent(url.pathname.split('/')[3].replace(/\+/g, ' '));
      const empty = [...google.empty].some((city) => query.includes(city));
      return res.end(mapsSearchPage(query, empty ? 0 : google.listings));
    }
    if (url.pathname.startsWith('/maps/place/')) {
      if (google.brokenPlaces) return res.end(html('<div role="main">Nothing here</div>'));
      const name = decodeURIComponent(url.pathname.split('/')[3]);
      const i = Number(name.match(/(\d+)$/)?.[1] ?? 1);
      return res.end(html(`<div role="main">${panel({ ...business('Miami, Florida', i), name })}</div>
        <a href="${placeHref('Elsewhere', business('Elsewhere', 77))}">People also search for</a><script>
        window.APP_INITIALIZATION_STATE = ${JSON.stringify([decodeURIComponent(url.href), placeHref('Elsewhere', business('Elsewhere', 77))].map((h) => h.match(/0x\w+:0x\w+/)?.[0]).filter(Boolean).map(placeData))};
        ${tabScript}</script>`));
    }
    if (url.pathname === '/maps/preview/place') {
      const hexFid = url.href.match(/0x[0-9a-f]+(?::|%3A)0x[0-9a-f]+/i)?.[0].replace(/%3A/i, ':');
      return res.end(`)]}'\n${JSON.stringify(hexFid ? placeData(hexFid) : [])}`);
    }
    if (url.pathname === '/search' && url.searchParams.get('tbm') === 'map') {
      const city = (url.searchParams.get('q') ?? '').split(/ in | near /i)[1] ?? 'Miami, Florida';
      return res.end(`)]}'\n${JSON.stringify([[null, [null, ...Array.from({ length: google.listings }, (_, i) => rankEntry(city, business(city, i + 1)))]]])}`);
    }
    if (url.pathname === '/search') {
      const q = url.searchParams.get('q') ?? '';
      const name = q.match(/"([^"]+)"/)?.[1] ?? q;
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, '');
      return res.end(html(`<div id="search"><div class="g"><a href="https://www.facebook.com/${slug}"><h3>${name} - Facebook</h3></a>
        <div class="VwiC3b">${name} Miami, Florida. Email info@${slug}.com</div></div></div>`));
    }
    res.end(html('ok'));
  }, tls);

  const context = await chromium.launchPersistentContext(path.join(dir, 'profile'), {
    executablePath: existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined,
    headless: false,
    args: [
      '--headless=new',
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
      '--ignore-certificate-errors',
      '--no-proxy-server',
      `--host-resolver-rules=MAP www.google.com 127.0.0.1:${site.address().port}, MAP ${SUPABASE_HOST} 127.0.0.1:${stack.tlsPort}, MAP * ~NOTFOUND, EXCLUDE 127.0.0.1`,
    ],
  });
  const workerOf = async () => context.serviceWorkers()[0] ?? context.waitForEvent('serviceworker');
  const worker = await workerOf();
  const extensionId = new URL(worker.url()).host;

  // Requests come from an extension page, exactly as the popup sends them.
  const page = await context.newPage();
  await page.goto(`chrome-extension://${extensionId}/src/billing/cancel.html`);
  const send = (message, timeoutMs = 15_000) =>
    page.evaluate(
      ([m, ms]) =>
        Promise.race([
          chrome.runtime.sendMessage(m),
          new Promise((_, reject) => setTimeout(() => reject(new Error(`no reply to ${m.type}`)), ms)),
        ]),
      [message, timeoutMs]
    );
  const state = async () => (await send({ type: 'GET_STATE' })).state;
  const until = async (test, what, ms = 40_000) => {
    const end = Date.now() + ms;
    let last;
    while (Date.now() < end) {
      last = await test();
      if (last) return last;
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error(`timed out waiting for ${what}`);
  };

  return {
    stack, google, context, page, extensionId, send, state, until,
    storage: (key = null) => page.evaluate((k) => chrome.storage.local.get(k), key),
    setStorage: (items) => page.evaluate((i) => chrome.storage.local.set(i), items),
    mapsTabs: () => context.pages().filter((p) => p.url().includes('google.com/maps/')),
    /** Kill the service worker the way Chrome does when it has been idle. */
    async stopWorker() {
      const [target] = context.serviceWorkers();
      const cdp = await context.browser()?.newBrowserCDPSession?.().catch(() => null);
      const session = cdp ?? (await context.newCDPSession(page));
      const { targetInfos } = await session.send('Target.getTargets');
      const info = targetInfos.find((t) => t.type === 'service_worker' && t.url.includes(extensionId));
      if (!info) throw new Error(`no worker to stop (${target?.url()})`);
      await session.send('Target.closeTarget', { targetId: info.targetId });
      await new Promise((r) => setTimeout(r, 300));
    },
    /** The signed-in (anonymous by default) user, optionally moved to another plan. */
    async signIn(plan = 'free') {
      await until(async () => (await send({ type: 'AUTH_REFRESH_STATE' })).state.profile, 'anonymous sign-in');
      const { state: user } = await send({ type: 'AUTH_GET_STATE' });
      if (plan !== 'free') {
        await stack.db.query('UPDATE profiles SET plan = $1 WHERE id = $2', [plan, user.profile.id]);
        await send({ type: 'AUTH_REFRESH_STATE' });
      }
      return user.profile.id;
    },
    async close() {
      await context.close();
      site.closeAllConnections();
      site.close();
      await stack.stop();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
