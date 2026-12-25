/**
 * Minimal Markdown → HTML renderer for blog posts.
 * Supports: #/##/### headings, paragraphs, - and 1. lists, > quotes,
 * pipe tables, ![images](src) on their own line, **bold**, *italic* and [links](url). Content is our own,
 * but text is still escaped so stray < or & can't break the page.
 */

export type FaqItem = { question: string; answer: string };

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const slugify = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');

function inline(text: string): string {
  let out = escapeHtml(text);
  out = out.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, href: string) => {
    const external = /^https?:\/\//.test(href);
    const attrs = external ? ' target="_blank" rel="noopener noreferrer"' : '';
    return `<a href="${href}"${attrs}>${label}</a>`;
  });
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return out;
}

const plain = (text: string) =>
  text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1');

const IMAGE_LINE = /^!\[([^\]]*)\]\(([^)\s]+)\)$/;
const isImageLine = (line: string) => IMAGE_LINE.test(line.trim());

const isTableRow = (line: string) => /^\|.*\|$/.test(line.trim());
const splitRow = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());

export function renderMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    const heading = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      const text = heading[2];
      html.push(`<h${level} id="${slugify(plain(text))}">${inline(text)}</h${level}>`);
      i += 1;
      continue;
    }

    const image = IMAGE_LINE.exec(trimmed);
    if (image) {
      const alt = escapeHtml(image[1]);
      const src = escapeHtml(image[2]);
      html.push(
        `<figure><img src="${src}" alt="${alt}" loading="lazy" decoding="async" /><figcaption>${alt}</figcaption></figure>`
      );
      i += 1;
      continue;
    }

    if (isTableRow(trimmed)) {
      const rows: string[] = [];
      while (i < lines.length && isTableRow(lines[i])) {
        rows.push(lines[i]);
        i += 1;
      }
      const [head, , ...body] = rows;
      const th = splitRow(head)
        .map((c) => `<th>${inline(c)}</th>`)
        .join('');
      const trs = body
        .map((r) => `<tr>${splitRow(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`)
        .join('');
      html.push(`<div class="table-wrap"><table><thead><tr>${th}</tr></thead><tbody>${trs}</tbody></table></div>`);
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quote.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      html.push(`<blockquote><p>${inline(quote.join(' '))}</p></blockquote>`);
      continue;
    }

    if (/^[-*]\s+/.test(trimmed) || /^\d+\.\s+/.test(trimmed)) {
      const ordered = /^\d+\.\s+/.test(trimmed);
      const pattern = ordered ? /^\d+\.\s+/ : /^[-*]\s+/;
      const items: string[] = [];
      while (i < lines.length && pattern.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(pattern, ''));
        i += 1;
      }
      const tag = ordered ? 'ol' : 'ul';
      // Keep numbering when a list is split by an image, e.g. steps 1-3, a screenshot, then steps 4-6.
      const start = ordered ? parseInt(trimmed, 10) : 1;
      const startAttr = start > 1 ? ` start="${start}"` : '';
      html.push(`<${tag}${startAttr}>${items.map((item) => `<li>${inline(item)}</li>`).join('')}</${tag}>`);
      continue;
    }

    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,3})\s/.test(lines[i].trim()) &&
      !isTableRow(lines[i]) &&
      !isImageLine(lines[i]) &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paragraph.push(lines[i].trim());
      i += 1;
    }
    html.push(`<p>${inline(paragraph.join(' '))}</p>`);
  }

  return html.join('\n');
}

/** Pull "### Question" + answer paragraphs from the FAQ section, for FAQPage schema. */
export function extractFaq(markdown: string): FaqItem[] {
  const lines = markdown.split('\n');
  const start = lines.findIndex((l) => /^##\s+Frequently asked questions/i.test(l.trim()));
  if (start === -1) return [];
  const items: FaqItem[] = [];
  let current: FaqItem | null = null;
  for (const raw of lines.slice(start + 1)) {
    const line = raw.trim();
    if (/^##\s/.test(line)) break;
    const q = /^###\s+(.*)$/.exec(line);
    if (q) {
      if (current) items.push(current);
      current = { question: plain(q[1]), answer: '' };
    } else if (current && line) {
      current.answer = `${current.answer} ${plain(line)}`.trim();
    }
  }
  if (current) items.push(current);
  return items;
}
