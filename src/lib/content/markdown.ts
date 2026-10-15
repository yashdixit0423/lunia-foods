import { Marked } from 'marked';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Links: http(s), mailto, tel and site-relative only; external ones open safely. */
function renderLink(label: string, href: string, title?: string | null): string {
  const safe = /^(https?:|mailto:|tel:|\/|#)/i.test(href) ? href : '#';
  const external = /^https?:/i.test(safe);
  return `<a href="${escapeHtml(safe)}"${title ? ` title="${escapeHtml(title)}"` : ''}${
    external ? ' rel="noopener" target="_blank"' : ''
  }>${label}</a>`;
}

/**
 * Markdown for admin-managed policy pages. Raw HTML in the source is escaped, and
 * links are limited to http(s), mailto, tel and site-relative URLs.
 */
const policy = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    html: ({ text }) => escapeHtml(text),
    link({ href, title, tokens }) {
      return renderLink(this.parser.parseInline(tokens), href, title);
    },
    // Images in policy text are not supported; keep the alt text.
    image: ({ text }) => escapeHtml(text),
  },
});

/**
 * Product description text blocks: the small subset admins need (paragraphs, bold, italic,
 * lists, links). Raw HTML — including <script> — is dropped entirely, not shown. Headings are
 * rendered as bold paragraphs so they can't break the page's heading order under
 * "About this product". Images come from image blocks, never from markdown.
 */
const description = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: () => '',
    link({ href, title, tokens }) {
      return renderLink(this.parser.parseInline(tokens), href, title);
    },
    image: ({ text }) => escapeHtml(text),
    heading({ tokens }) {
      return `<p><strong>${this.parser.parseInline(tokens)}</strong></p>\n`;
    },
    code: ({ text }) => `<p>${escapeHtml(text)}</p>\n`,
    codespan: ({ text }) => escapeHtml(text),
    table: () => '',
    hr: () => '',
  },
});

export function renderMarkdown(source: string): string {
  return policy.parse(source, { async: false });
}

// Inline HTML is tokenised tag by tag, so dropping tags would leave a script's body behind as
// text. Remove script/style/template elements (with their content, or to the end if unclosed).
const EXECUTABLE = /<(script|style|template|noscript|iframe)\b[\s\S]*?(<\/\1\s*>|$)/gi;

export function renderDescriptionMarkdown(source: string): string {
  return description.parse(source.replace(EXECUTABLE, ''), { async: false });
}

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&nbsp;': ' ',
};

/** Plain text of a description markdown block (for search and the legacy `description`). */
export function descriptionMarkdownToText(source: string): string {
  return renderDescriptionMarkdown(source)
    .replace(/<\/li>\s*/g, '\n')
    .replace(/<\/(p|ul|ol)>\s*/g, '\n\n')
    .replace(/<br\s*\/?>\s*/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
