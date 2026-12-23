import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import TrackedOutboundLink from '@/components/analytics/TrackedOutboundLink';
import { CHROME_STORE_URL, SEO, SITE } from '@/content/site';
import { formatDate, getAllPosts, getPost } from '@/lib/blog';
import { extractFaq, renderMarkdown } from '@/lib/markdown';

type Props = { params: { slug: string } };

export const dynamicParams = false;

export function generateStaticParams() {
  return getAllPosts().map((post) => ({ slug: post.slug }));
}

export function generateMetadata({ params }: Props): Metadata {
  const post = getPost(params.slug);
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

export default function BlogPostPage({ params }: Props) {
  const post = getPost(params.slug);
  if (!post) notFound();

  const url = `${SITE.url}/blog/${post.slug}`;
  const faq = extractFaq(post.body);
  const schema: Record<string, unknown>[] = [
    {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.description,
      datePublished: post.date,
      dateModified: post.updated,
      mainEntityOfPage: url,
      image: SEO.ogImage,
      author: { '@type': 'Organization', name: SITE.name, url: SITE.url },
      publisher: {
        '@type': 'Organization',
        name: SITE.name,
        logo: { '@type': 'ImageObject', url: `${SITE.url}/icons/icon.svg` },
      },
    },
  ];
  if (faq.length > 0) {
    schema.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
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
          {formatDate(post.date)} · {post.readMinutes} min read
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
      </div>

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, '\\u003c') }}
      />
    </article>
  );
}
