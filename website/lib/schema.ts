import { CHROME_STORE_URL, SITE } from '@/content/site';

/**
 * Shared schema.org structured data. Each page outputs its own JSON-LD,
 * and the Organization and WebSite nodes are referenced by @id so that
 * every page points at the same entities.
 */

export const ORG_ID = `${SITE.url}/#organization`;
export const WEBSITE_ID = `${SITE.url}/#website`;
export const LOGO_URL = `${SITE.url}/icons/icon.svg`;

/** Other ways people write the brand, so search engines tie them all to this site. */
export const BRAND_ALTERNATE_NAMES = ['RankMap', 'RankMapPro', 'Rank Map Pro', SITE.domain];

export const organizationSchema = {
  '@type': 'Organization',
  '@id': ORG_ID,
  name: SITE.name,
  alternateName: BRAND_ALTERNATE_NAMES,
  url: SITE.url,
  description: SITE.description,
  logo: { '@type': 'ImageObject', url: LOGO_URL, width: 128, height: 128 },
  email: SITE.email,
  sameAs: [CHROME_STORE_URL],
};

export const websiteSchema = {
  '@type': 'WebSite',
  '@id': WEBSITE_ID,
  name: SITE.name,
  alternateName: BRAND_ALTERNATE_NAMES,
  url: SITE.url,
  inLanguage: 'en',
  publisher: { '@id': ORG_ID },
};

/** Breadcrumb trail; the last item is the current page. */
export function breadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

/** Wrap nodes in one @graph and make the JSON safe to inline in a script tag. */
export function jsonLd(nodes: Record<string, unknown>[]) {
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes }).replace(/</g, '\\u003c');
}
