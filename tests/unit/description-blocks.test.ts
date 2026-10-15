import { describe, expect, it } from 'vitest';
import {
  blocksToPlainText,
  descriptionBlocksSchema,
  formBlocksSchema,
  isDescriptionImagePath,
  parseStoredBlocks,
  type DescriptionBlock,
} from '@/lib/catalog/description-blocks';
import { descriptionMarkdownToText, renderDescriptionMarkdown } from '@/lib/content/markdown';

const PID = '72000000-0000-4000-8000-000000000001';
const OTHER = '72000000-0000-4000-8000-000000000999';
const path = (product = PID, ext = 'webp') =>
  `products/${product}/description/${crypto.randomUUID()}.${ext}`;
const img = (over: Record<string, unknown> = {}) => ({
  type: 'image',
  path: path(),
  alt: 'Back label of the 5 kg pack',
  width: 1200,
  height: 900,
  layout: 'inset',
  ...over,
});
const txt = (markdown = 'Stone-ground **whole wheat**.') => ({ type: 'text', markdown });
const ok = (blocks: unknown) => descriptionBlocksSchema(PID).safeParse(blocks).success;

describe('description block schema', () => {
  it('accepts text + image + text in order', () => {
    expect(ok([txt(), img(), txt('More')])).toBe(true);
    expect(ok([])).toBe(true);
  });
  it('rejects an unknown block type', () => {
    expect(ok([{ type: 'video', path: path() }])).toBe(false);
  });
  it('requires alt text of 5–200 characters (trimmed)', () => {
    const noAlt = Object.fromEntries(Object.entries(img()).filter(([k]) => k !== 'alt'));
    expect(ok([noAlt])).toBe(false);
    expect(ok([img({ alt: 'pic' })])).toBe(false);
    expect(ok([img({ alt: '   abc   ' })])).toBe(false);
    expect(ok([img({ alt: 'a'.repeat(201) })])).toBe(false);
  });
  it('limits images to 8 and blocks to 20', () => {
    expect(ok(Array.from({ length: 8 }, () => img()))).toBe(true);
    expect(ok(Array.from({ length: 9 }, () => img()))).toBe(false);
    expect(ok(Array.from({ length: 20 }, (_, i) => txt(`t${i}`)))).toBe(true);
    expect(ok(Array.from({ length: 21 }, (_, i) => txt(`t${i}`)))).toBe(false);
  });
  it('rejects external URLs, other products, traversal and other folders', () => {
    expect(ok([img({ path: 'https://evil.example/x.webp' })])).toBe(false);
    expect(ok([img({ path: '//evil.example/x.webp' })])).toBe(false);
    expect(ok([img({ path: path(OTHER) })])).toBe(false);
    expect(ok([img({ path: `products/${PID}/description/../../x.webp` })])).toBe(false);
    expect(ok([img({ path: `products/${PID}/gallery/${crypto.randomUUID()}.webp` })])).toBe(false);
    expect(isDescriptionImagePath(path(PID, 'jpg'), PID)).toBe(true);
    expect(isDescriptionImagePath(path(PID, 'gif'), PID)).toBe(false);
  });
  it('enforces text length, blank text, layout and integer sizes', () => {
    expect(ok([txt('a'.repeat(3000))])).toBe(true);
    expect(ok([txt('a'.repeat(3001))])).toBe(false);
    expect(ok([txt('   ')])).toBe(false);
    expect(ok([img({ layout: 'left' })])).toBe(false);
    expect(ok([img({ width: 12.5 })])).toBe(false);
    expect(ok([img({ caption: 'c'.repeat(201) })])).toBe(false);
  });
  it('storefront parsing drops invalid data instead of rendering it', () => {
    expect(parseStoredBlocks([img({ path: 'https://evil.example/x.webp' })], PID)).toEqual([]);
    expect(parseStoredBlocks('nope', PID)).toEqual([]);
    expect(parseStoredBlocks([txt()], PID)).toHaveLength(1);
  });
});

describe('admin form schema', () => {
  it('strips the client-only uid and empty captions; blocks images on new products', () => {
    const out = formBlocksSchema(PID).parse([
      { uid: 'k1', ...txt('Hi') },
      { uid: 'k2', ...img({ caption: '  ' }) },
    ]);
    expect(out[0]).toEqual({ type: 'text', markdown: 'Hi' });
    expect(out[1]).not.toHaveProperty('uid');
    expect(out[1]).not.toHaveProperty('caption');
    expect(formBlocksSchema(null).safeParse([img()]).success).toBe(false);
  });
  it('explains an unfinished image block', () => {
    const r = formBlocksSchema(PID).safeParse([img({ path: '' })]);
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/wait for the upload/);
  });
});

describe('blocksToPlainText', () => {
  it('joins text blocks in order, without markdown or images', () => {
    const blocks: DescriptionBlock[] = [
      { type: 'text', markdown: 'Made from **whole** wheat.\n\n- Soft rotis\n- No maida' },
      img() as DescriptionBlock,
      { type: 'text', markdown: 'See [our story](/our-story) & more.' },
    ];
    expect(blocksToPlainText(blocks)).toBe(
      'Made from whole wheat.\n\nSoft rotis\nNo maida\n\nSee our story & more.',
    );
  });
  it('is empty for image-only descriptions', () => {
    expect(blocksToPlainText([img() as DescriptionBlock])).toBe('');
  });
});

describe('description markdown renderer', () => {
  it('drops raw HTML and script tags entirely', () => {
    const html = renderDescriptionMarkdown(
      'Hello <script>alert(1)</script> <img src=x onerror=alert(1)> <b>bold</b>\n\n<div onclick="x()">block</div>',
    );
    expect(html).not.toMatch(/<script|<img|onerror|onclick|<div|<b>/i);
    expect(html).toContain('Hello');
    expect(html).not.toContain('alert(1)'); // the script's body goes too, not just its tags
    expect(renderDescriptionMarkdown('a <SCRIPT>x()')).not.toContain('x()'); // unclosed
    expect(descriptionMarkdownToText('<script>alert(1)</script>Safe')).not.toContain('script');
  });
  it('keeps the allowed subset and neutralises dangerous links', () => {
    const html = renderDescriptionMarkdown(
      '**b** *i*\n\n- one\n\n[x](javascript:alert(1)) [ok](/shop)',
    );
    expect(html).toContain('<strong>b</strong>');
    expect(html).toContain('<em>i</em>');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('href="#"');
    expect(html).toContain('href="/shop"');
  });
  it('turns headings into bold paragraphs and ignores markdown images', () => {
    const html = renderDescriptionMarkdown('# Big\n\n![alt text](https://evil.example/x.png)');
    expect(html).not.toMatch(/<h\d/);
    expect(html).toContain('<p><strong>Big</strong></p>');
    expect(html).not.toContain('evil.example');
  });
});
