import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '@/lib/content/markdown';

describe('renderMarkdown', () => {
  it('renders headings, lists and emphasis', () => {
    const html = renderMarkdown('## Title\n\n- **one**\n- two');
    expect(html).toContain('<h2>Title</h2>');
    expect(html).toContain('<strong>one</strong>');
    expect(html).toContain('<li>two</li>');
  });

  it('escapes raw HTML instead of rendering it', () => {
    const html = renderMarkdown('Hello <script>alert(1)</script> <img src=x onerror=alert(1)>');
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });

  it('neutralises javascript: links and marks external links', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).toContain('href="#"');
    const ext = renderMarkdown('[Razorpay](https://razorpay.com)');
    expect(ext).toContain('rel="noopener"');
    expect(renderMarkdown('[Contact](/contact)')).toContain('href="/contact"');
  });
});
