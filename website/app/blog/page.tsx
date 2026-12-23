import type { Metadata } from 'next';
import Link from 'next/link';
import { SEO, SITE } from '@/content/site';
import { formatDate, getAllPosts } from '@/lib/blog';

const TITLE = 'Blog: Local SEO and Google Maps Lead Generation';
const DESCRIPTION =
  'Guides on finding local businesses without websites, auditing Google Business Profiles and checking Google Maps rankings.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: `${SITE.url}/blog` },
  openGraph: {
    title: `${TITLE} | ${SITE.name}`,
    description: DESCRIPTION,
    url: `${SITE.url}/blog`,
    type: 'website',
    images: [{ url: SEO.ogImage, width: SEO.ogImageWidth, height: SEO.ogImageHeight, alt: SEO.ogImageAlt }],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${TITLE} | ${SITE.name}`,
    description: DESCRIPTION,
    images: [SEO.ogImage],
  },
};

export default function BlogIndexPage() {
  const posts = getAllPosts();

  return (
    <section className="blog-page">
      <div className="container blog-index">
        <h1>RankMap Pro blog</h1>
        <p className="blog-lead">
          Practical guides for web designers and local SEOs: finding businesses without websites,
          auditing Google Business Profiles and checking Google Maps rankings.
        </p>

        <ul className="blog-list">
          {posts.map((post) => (
            <li key={post.slug} className="blog-card">
              <Link href={`/blog/${post.slug}`}>
                <h2>{post.title}</h2>
                <p>{post.description}</p>
                <span className="blog-meta">
                  {formatDate(post.date)} · {post.readMinutes} min read
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
