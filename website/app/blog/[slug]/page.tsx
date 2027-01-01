import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import TrackedOutboundLink from '@/components/analytics/TrackedOutboundLink';
import { CHROME_STORE_URL, SEO, SITE } from '@/content/site';
import { formatDate, getAllPosts, getPost } from '@/lib/blog';
import { extractFaq, renderMarkdown } from '@/lib/markdown';
import { ORG_ID, WEBSITE_ID, breadcrumbSchema, jsonLd, organizationSchema } from '@/lib/schema';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

/**
 * Per-post overrides for the "More from the blog" box: on these posts, the card
 * for `from` is replaced with `to`, so the rank checker guide gets internal links.
 */
const RANK_CHECKER_SWAP = { from: 'gbp-audit-chrome-extension', to: 'check-google-maps-ranking' };
const RELATED_SWAPS: Record<string, { from: string; to: string }> = {
  'google-3-pack': RANK_CHECKER_SWAP,
  'google-business-profile-audit': RANK_CHECKER_SWAP,
  'how-to-find-businesses-without-websites': RANK_CHECKER_SWAP,
  'tools-to-find-businesses-without-websites': RANK_CHECKER_SWAP,
};

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  const url = `${SITE.url}/blog/${post.slug}`;
  return {
    title: { absolute: post.seoTitle },
    description: post.description,
    keywords: [post.keyword],
    alternates: { canonical: url },
    openGraph: {
      title: post.seoTitle,
      description: post.description,
      url,
      type: 'article',
      publishedTime: post.date,
      modifiedTime: post.updated,
      images: [{ url: SEO.ogImage, width: SEO.ogImageWidth, height: SEO.ogImageHeight, alt: SEO.ogImageAlt }],
    },
    twitter: {
      card: 'summary_large_image',
      title: post.seoTitle,
      description: post.description,
      images: [SEO.ogImage],
    },
  };
}

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const url = `${SITE.url}/blog/${post.slug}`;
  const faq = extractFaq(post.body);
  const allPosts = getAllPosts();
  let related = allPosts.filter((other) => other.slug !== post.slug).slice(0, 4);
  const swap = RELATED_SWAPS[post.slug];
  if (swap) {
    const replacement = allPosts.find((other) => other.slug === swap.to);
    if (replacement && !related.some((other) => other.slug === swap.to)) {
      related = related.map((other) => (other.slug === swap.from ? replacement : other));
    }
  }
  const schema: Record<string, unknown>[] = [
    {
      '@type': 'BlogPosting',
      '@id': `${url}#article`,
      headline: post.title,
      description: post.description,
      keywords: post.keyword,
      datePublished: post.date,
      dateModified: post.updated,
      inLanguage: 'en',
      url,
      mainEntityOfPage: { '@type': 'WebPage', '@id': url },
      image: { '@type': 'ImageObject', url: SEO.ogImage, width: SEO.ogImageWidth, height: SEO.ogImageHeight },
      wordCount: post.body.split(/\s+/).length,
      isPartOf: { '@id': `${SITE.url}/blog#blog` },
      author: { '@id': ORG_ID },
      publisher: { '@id': ORG_ID },
    },
    organizationSchema,
    breadcrumbSchema([
      { name: 'Home', url: SITE.url },
      { name: 'Blog', url: `${SITE.url}/blog` },
      { name: post.title, url },
    ]),
  ];
  if (faq.length > 0) {
    schema.push({
      '@type': 'FAQPage',
      '@id': `${url}#faq`,
      isPartOf: { '@id': WEBSITE_ID },
      mainEntity: faq.map((item) => ({
        '@type': 'Question',
        name: item.question,
        acceptedAnswer: { '@type': 'Answer', text: item.answer },
      })),
    });
  }

  return (
    <article className="blog-page">
      <div className="container blog-article">
        <p className="blog-back">
          <Link href="/blog">← All posts</Link>
        </p>
        <h1>{post.title}</h1>
        <p className="blog-meta">
          By the {SITE.name} team · {formatDate(post.date)} · {post.readMinutes} min read
        </p>

        <div className="blog-body" dangerouslySetInnerHTML={{ __html: renderMarkdown(post.body) }} />

        <aside className="blog-cta">
          <strong>Try RankMap Pro free</strong>
          <p>
            Find businesses with no website, audit Google Business Profiles and check rankings,
            right inside Google Maps.
          </p>
          <TrackedOutboundLink
            href={CHROME_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-primary"
            ctaKind="install"
            location={`blog_${post.slug}`}
          >
            Install free on Chrome
          </TrackedOutboundLink>
        </aside>

        {related.length > 0 ? (
          <nav className="blog-related" aria-label="More from the blog">
            <h2>More from the {SITE.name} blog</h2>
            <ul>
              {related.map((other) => (
                <li key={other.slug}>
                  <Link href={`/blog/${other.slug}`}>{other.title}</Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd(schema) }}
      />
    </article>
  );
}
