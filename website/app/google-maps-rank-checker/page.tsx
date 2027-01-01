import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import TrackedOutboundLink from '@/components/analytics/TrackedOutboundLink';
import { CHROME_STORE_URL, CREEM_CHECKOUT_URL, LIFETIME_PRICING, SEO, SITE } from '@/content/site';
import { renderMarkdown } from '@/lib/markdown';
import { ORG_ID, WEBSITE_ID, breadcrumbSchema, jsonLd } from '@/lib/schema';

/**
 * Tool-first landing page for "google maps rank checker" searches.
 * The body copy lives in content/pages/google-maps-rank-checker.md.
 */

const PAGE_PATH = '/google-maps-rank-checker';
const PAGE_URL = `${SITE.url}${PAGE_PATH}`;
const TITLE = 'Google Maps Rank Checker: Free Google Maps Ranking Check';
const DESCRIPTION =
  'Free Google Map rank checker for Chrome. Run a Google Maps ranking check from any pin on the map and see who outranks you at each spot.';
const H1 = 'Free Google Maps Rank Checker for Chrome';

const body = fs.readFileSync(path.join(process.cwd(), 'content', 'pages', 'google-maps-rank-checker.md'), 'utf8');

const strip = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();

/** Question H2s ("## ...?") and the paragraphs under them, for FAQPage schema. */
function questionSections(markdown: string) {
  const items: { question: string; answer: string }[] = [];
  let current: { question: string; answer: string } | null = null;
  for (const raw of markdown.split('\n')) {
    const line = raw.trim();
    const heading = /^##\s+(.*)$/.exec(line);
    if (heading) {
      if (current) items.push(current);
      current = heading[1].endsWith('?') ? { question: strip(heading[1]), answer: '' } : null;
    } else if (current && line && !line.startsWith('!') && !line.startsWith('|')) {
      current.answer = `${current.answer} ${strip(line)}`.trim();
    }
  }
  if (current) items.push(current);
  return items;
}

const faq = questionSections(body);

const schema = jsonLd([
  {
    '@type': 'WebPage',
    '@id': `${PAGE_URL}#webpage`,
    url: PAGE_URL,
    name: TITLE,
    description: DESCRIPTION,
    inLanguage: 'en',
    isPartOf: { '@id': WEBSITE_ID },
    about: { '@id': `${SITE.url}/#software` },
    publisher: { '@id': ORG_ID },
  },
  breadcrumbSchema([
    { name: 'Home', url: SITE.url },
    { name: 'Google Maps rank checker', url: PAGE_URL },
  ]),
  {
    '@type': 'FAQPage',
    '@id': `${PAGE_URL}#faq`,
    isPartOf: { '@id': WEBSITE_ID },
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  },
]);

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  keywords: ['google maps rank checker', 'google maps ranking check', 'google maps rank tracker'],
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: PAGE_URL,
    type: 'website',
    images: [{ url: SEO.ogImage, width: SEO.ogImageWidth, height: SEO.ogImageHeight, alt: SEO.ogImageAlt }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [SEO.ogImage],
  },
};

function InstallButtons({ location }: { location: string }) {
  return (
    <p className="rank-checker-ctas">
      <TrackedOutboundLink
        href={CHROME_STORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary"
        ctaKind="install"
        location={location}
      >
        Install free on Chrome
      </TrackedOutboundLink>
      <TrackedOutboundLink
        href={CREEM_CHECKOUT_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-secondary"
        ctaKind="checkout"
        location={location}
      >
        Get Lifetime for {LIFETIME_PRICING.priceLabel}
      </TrackedOutboundLink>
    </p>
  );
}

export default function GoogleMapsRankCheckerPage() {
  return (
    <article className="blog-page">
      <div className="container blog-article">
        <h1>{H1}</h1>
        <p className="rank-checker-lead">
          RankMap Pro is a free Google Maps rank checker that works inside Google Maps. Type a keyword, drop
          pins or build a 3×3 grid, and see where a business ranks at every pin, with the businesses above it.
        </p>
        <InstallButtons location="rank_checker_top" />

        <div className="blog-body" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />

        <aside className="blog-cta">
          <strong>Check your rank from any spot</strong>
          <p>
            Free on Chrome with one pin at a time, or {LIFETIME_PRICING.priceLabel} once for up to 99 pins.
            Lifetime has a {SITE.moneyBackGuarantee.charAt(0).toLowerCase() + SITE.moneyBackGuarantee.slice(1)}
          </p>
          <InstallButtons location="rank_checker_bottom" />
        </aside>
      </div>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} />
    </article>
  );
}
