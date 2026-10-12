// Copies the subsetted WOFF2 files we self-host from @fontsource packages into
// public/fonts/. Only these three files ship; @font-face lives in src/styles/fonts.css.
import { copyFile, mkdir } from 'node:fs/promises';

const FILES = [
  [
    '@fontsource/dm-serif-display/files/dm-serif-display-latin-400-normal.woff2',
    'dm-serif-display-latin-400.woff2',
  ],
  ['@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', 'inter-latin-var.woff2'],
  [
    '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-400-normal.woff2',
    'noto-sans-devanagari-400.woff2',
  ],
  [
    '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-600-normal.woff2',
    'noto-sans-devanagari-600.woff2',
  ],
];

await mkdir('public/fonts', { recursive: true });
for (const [from, to] of FILES) await copyFile(`node_modules/${from}`, `public/fonts/${to}`);
console.log(`Copied ${FILES.length} font files to public/fonts`);
