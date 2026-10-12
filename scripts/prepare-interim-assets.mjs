// Builds the interim derived assets (logo crop, pack-shot crops) from the
// untouched originals in assets/reference/. Re-runnable; output goes to
// assets/derived/. Nothing here redraws or retypes any brand mark.
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { DERIVED_DIR, REFERENCE_DIR } from './image-sources.mjs';

await mkdir(DERIVED_DIR, { recursive: true });

// 1. Interim logo: crop the serif "LUNIA FOODS ™" lockup from the Sooji front
//    mockup and drop the pale, low-saturation background (white + grey line-art)
//    to transparency. Brand colours (green/orange/gold) are saturated or dark,
//    so they survive; the mark itself is not altered.
{
  const src = `${REFERENCE_DIR}/PHOTO-2026-10-12-13-30-47 2.jpg`;
  const crop = { left: 358, top: 92, width: 384, height: 312 };
  const { data, info } = await sharp(src)
    .extract(crop)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255;
    const g = data[i + 1] / 255;
    const b = data[i + 2] / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const lightness = (max + min) / 2;
    const saturation = max === min ? 0 : (max - min) / (1 - Math.abs(2 * lightness - 1));
    // "Ink-ness": how far a pixel is from pale neutral background.
    const ink = Math.max(saturation * 1.6 - 0.25, (0.82 - lightness) * 3);
    const alpha = Math.min(1, Math.max(0, ink));
    data[i + 3] = Math.round(alpha * 255);
  }

  await sharp(data, { raw: info })
    .trim({ threshold: 1 })
    .png()
    .toFile(`${DERIVED_DIR}/lunia-logo-interim.png`);
}

// 2. Bhoramdev 5 kg real photo (image A): tight crop to the pack, excluding the
//    phone date stamp burned into the bottom-left corner.
await sharp(`${REFERENCE_DIR}/WhatsApp Image 2026-10-12 at 13.30.44 (1).jpeg`)
  .extract({ left: 70, top: 270, width: 940, height: 1200 })
  .jpeg({ quality: 92, mozjpeg: true })
  .toFile(`${DERIVED_DIR}/bhoramdev-5kg-pack-interim.jpg`);

// 3. Bhoramdev pack in the facility (image B): crop to pack + hopper context.
await sharp(`${REFERENCE_DIR}/WhatsApp Image 2026-10-12 at 13.30.47 copy.jpeg`)
  .extract({ left: 0, top: 120, width: 899, height: 1479 })
  .jpeg({ quality: 92, mozjpeg: true })
  .toFile(`${DERIVED_DIR}/bhoramdev-5kg-facility.jpg`);

console.log('Interim assets written to', DERIVED_DIR);
