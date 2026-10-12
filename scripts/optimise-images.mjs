// Generates AVIF + WebP variants for every approved image in image-sources.mjs
// into public/images/, and records intrinsic sizes to src/data/images.json so
// <img> tags always carry width/height (no layout shift).
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { DEFAULT_WIDTHS, EXCLUDED_SOURCES, IMAGE_SOURCES } from './image-sources.mjs';

const OUT_DIR = 'public/images';
const DATA_FILE = 'src/data/images.json';

const excluded = new Set(EXCLUDED_SOURCES.map((e) => e.file));
for (const img of IMAGE_SOURCES) {
  if (excluded.has(path.basename(img.source))) {
    throw new Error(`Refusing to publish excluded reference image: ${img.source}`);
  }
}

await rm(OUT_DIR, { recursive: true, force: true });
await mkdir(OUT_DIR, { recursive: true });

const manifest = {};

for (const img of IMAGE_SOURCES) {
  const meta = await sharp(img.source).rotate().metadata();
  const srcWidth = meta.autoOrient?.width ?? meta.width;
  const srcHeight = meta.autoOrient?.height ?? meta.height;
  const requested = img.widths ?? DEFAULT_WIDTHS;
  // Never upscale; if every requested width is larger, ship the native width once.
  let widths = requested.filter((w) => w <= srcWidth);
  // Keep the native resolution as the top variant when it falls between steps.
  const maxRequested = Math.max(...requested);
  if (widths.length === 0 || (srcWidth < maxRequested && srcWidth > Math.max(...widths))) {
    widths.push(srcWidth);
  }

  const variants = [];
  for (const width of widths) {
    const height = Math.round((srcHeight * width) / srcWidth);
    const base = sharp(img.source).rotate().resize({ width, withoutEnlargement: true });
    const avif = `${img.slug}-${width}.avif`;
    const webp = `${img.slug}-${width}.webp`;
    await base
      .clone()
      .avif({ quality: img.alpha ? 60 : 50, effort: 6 })
      .toFile(path.join(OUT_DIR, avif));
    await base
      .clone()
      .webp({ quality: img.alpha ? 85 : 74, alphaQuality: 90, effort: 6 })
      .toFile(path.join(OUT_DIR, webp));
    variants.push({
      width,
      height,
      avif: `/images/${avif}`,
      webp: `/images/${webp}`,
      avifBytes: (await stat(path.join(OUT_DIR, avif))).size,
      webpBytes: (await stat(path.join(OUT_DIR, webp))).size,
    });
  }

  manifest[img.slug] = {
    source: img.source,
    kind: img.kind,
    purpose: img.purpose,
    interim: img.interim ?? false,
    width: srcWidth,
    height: srcHeight,
    variants,
  };
  const largest = variants.at(-1);
  console.log(
    `${img.slug.padEnd(28)} ${srcWidth}x${srcHeight} → ${widths.join('/')}  (largest webp ${(largest.webpBytes / 1024).toFixed(0)} KB)`,
  );
}

await mkdir(path.dirname(DATA_FILE), { recursive: true });
await writeFile(DATA_FILE, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`\nWrote ${Object.keys(manifest).length} images → ${OUT_DIR}, sizes → ${DATA_FILE}`);
