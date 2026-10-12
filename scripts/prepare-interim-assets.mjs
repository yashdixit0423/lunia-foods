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

// 3b. Flour bowl mood crop (image E): bowl, grain and sack only. Excludes the
//     Hindi headline, the Bhoramdev lockup and the unverified "0% Maida" claim.
await sharp(`${REFERENCE_DIR}/PHOTO-2026-10-12-13-30-47.jpg`)
  .extract({ left: 712, top: 360, width: 542, height: 894 })
  .jpeg({ quality: 92, mozjpeg: true })
  .toFile(`${DERIVED_DIR}/flour-bowl-crop.jpg`);

// 4. Line-art motifs from the pack artwork (Sooji front, image I): the farmhouse
//    and wheat-field engravings used as faint decorative backgrounds. Grey ink
//    becomes alpha; coloured pack elements (orange edge, gold frame) are dropped.
//    Recoloured to a single ink so CSS opacity controls the strength.
async function lineArt(region, out) {
  const { data, info } = await sharp(`${REFERENCE_DIR}/PHOTO-2026-10-12-13-30-47 2.jpg`)
    .extract(region)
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
    const chroma = max - min;
    // Only neutral grey ink survives; anything coloured is pack artwork, not line-art.
    const ink = chroma > 0.12 ? 0 : Math.min(1, Math.max(0, (0.93 - lightness) * 2.6));
    data[i] = 0x17;
    data[i + 1] = 0x3a;
    data[i + 2] = 0x26;
    data[i + 3] = Math.round(ink * 255);
  }
  await sharp(data, { raw: info })
    .png({ compressionLevel: 9, palette: true })
    .toFile(`${DERIVED_DIR}/${out}`);
}
await lineArt({ left: 75, top: 190, width: 232, height: 310 }, 'lineart-farm.png');
await lineArt({ left: 780, top: 190, width: 232, height: 330 }, 'lineart-field.png');

// 5. Favicon / touch icon: the leaf mark from the interim logo crop, on ivory.
{
  const leaves = await sharp(`${DERIVED_DIR}/lunia-logo-interim.png`)
    .extract({ left: 88, top: 0, width: 204, height: 182 })
    .toBuffer();
  // sharp needs a buffer for composite inputs
  const make = async (size, pad, file) => {
    const inner = await sharp(leaves)
      .resize({
        width: size - pad * 2,
        height: size - pad * 2,
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .toBuffer();
    await sharp({ create: { width: size, height: size, channels: 4, background: '#F8F3E8' } })
      .composite([{ input: inner, gravity: 'center' }])
      .png()
      .toFile(file);
  };
  await mkdir('public', { recursive: true });
  await make(32, 2, 'public/favicon-32.png');
  await make(180, 22, 'public/apple-touch-icon.png');
  await make(512, 64, 'public/icon-512.png');
}

// 6. Default social share image (1200×630): interim logo + real pack photo on cream.
{
  const logo = await sharp(`${DERIVED_DIR}/lunia-logo-interim.png`)
    .resize({ width: 380 })
    .toBuffer();
  const pack = await sharp(`${DERIVED_DIR}/bhoramdev-5kg-pack-interim.jpg`)
    .resize({ width: 430, height: 550, fit: 'cover' })
    .toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: '#EFE5D1' } })
    .composite([
      { input: logo, left: 150, top: 160 },
      { input: pack, left: 690, top: 40 },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile('public/og-default.jpg');
}

console.log('Interim assets written to', DERIVED_DIR, 'and public/');
