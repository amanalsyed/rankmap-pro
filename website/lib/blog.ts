import fs from 'node:fs';
import path from 'node:path';

/**
 * Blog posts live as Markdown files in content/posts/<slug>.md.
 * Each file starts with a simple frontmatter block:
 *
 * ---
 * title: Post title shown as the H1
 * seoTitle: Title tag, under 60 characters
 * description: Meta description, under 155 characters
 * date: 2026-12-23
 * updated: 2026-12-23   (optional)
 * keyword: main target keyword
 * ---
 */

export type BlogPost = {
  slug: string;
  title: string;
  seoTitle: string;
  description: string;
  date: string;
  updated: string;
  keyword: string;
  body: string;
  readMinutes: number;
};

const POSTS_DIR = path.join(process.cwd(), 'content', 'posts');

function parseFile(slug: string, raw: string): BlogPost {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw.replace(/\r\n/g, '\n'));
  if (!match) throw new Error(`Blog post "${slug}" is missing its frontmatter block.`);
  const meta: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const idx = line.indexOf(':');
    if (idx > 0) meta[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  const body = match[2].trim();
  const words = body.split(/\s+/).length;
  const title = meta.title ?? slug;
  return {
    slug,
    title,
    seoTitle: meta.seoTitle ?? title,
    description: meta.description ?? '',
    date: meta.date ?? '',
    updated: meta.updated ?? meta.date ?? '',
    keyword: meta.keyword ?? '',
    body,
    readMinutes: Math.max(1, Math.round(words / 220)),
  };
}

export function getAllPosts(): BlogPost[] {
  if (!fs.existsSync(POSTS_DIR)) return [];
  return fs
    .readdirSync(POSTS_DIR)
    .filter((file) => file.endsWith('.md'))
    .map((file) => {
      const slug = file.replace(/\.md$/, '');
      return parseFile(slug, fs.readFileSync(path.join(POSTS_DIR, file), 'utf8'));
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getPost(slug: string): BlogPost | undefined {
  return getAllPosts().find((post) => post.slug === slug);
}

export const formatDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
