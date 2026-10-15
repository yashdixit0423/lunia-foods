// Single source of truth for which reference images may be published, and how.
// Anything not listed here is never copied to public/. See docs/ASSET_MANIFEST.md.

export const REFERENCE_DIR = 'assets/reference';
export const DERIVED_DIR = 'assets/derived';

/**
 * @typedef {{
 *   slug: string;
 *   source: string;            // path relative to repo root
 *   purpose: string;
 *   kind: 'product' | 'editorial' | 'mood' | 'logo' | 'decor' | 'future-catalogue';
 *   interim?: boolean;         // placeholder until the owner supplies a proper asset
 *   alpha?: boolean;           // keep transparency (logo)
 *   widths?: number[];
 * }} ImageSource
 */

/** @type {ImageSource[]} */
export const IMAGE_SOURCES = [
  {
    slug: 'lunia-logo-interim',
    source: `${DERIVED_DIR}/lunia-logo-interim.png`,
    purpose:
      'Header/footer logo — INTERIM masked crop of the serif lockup (Sooji front). Replace with master vector.',
    kind: 'logo',
    interim: true,
    alpha: true,
    widths: [192, 384],
  },
  {
    slug: 'lineart-farm',
    source: `${DERIVED_DIR}/lineart-farm.png`,
    purpose:
      'Decorative farmhouse engraving lifted from the pack artwork (image I), recoloured to one ink.',
    kind: 'decor',
    alpha: true,
    widths: [232],
  },
  {
    slug: 'lineart-field',
    source: `${DERIVED_DIR}/lineart-field.png`,
    purpose:
      'Decorative wheat-field engraving lifted from the pack artwork (image I), recoloured to one ink.',
    kind: 'decor',
    alpha: true,
    widths: [232],
  },
  {
    slug: 'bhoramdev-5kg-pack',
    source: `${DERIVED_DIR}/bhoramdev-5kg-pack-interim.jpg`,
    purpose:
      'Bhoramdev 5 kg real pack photo, cropped tight (image A). Product gallery / hero pack until pro pack shots exist.',
    kind: 'product',
    interim: true,
  },
  {
    slug: 'bhoramdev-5kg-facility',
    source: `${DERIVED_DIR}/bhoramdev-5kg-facility.jpg`,
    purpose:
      'Bhoramdev 5 kg pack in the facility, steel hopper behind (image B). Our Story / secondary gallery.',
    kind: 'editorial',
  },
  {
    slug: 'facility-gate',
    source: `${REFERENCE_DIR}/WhatsApp Image 2026-10-12 at 13.30.47.jpeg`,
    purpose:
      'Facility entrance gate "LUNIA FOODS · JFPL KAWARDHA" (image C). Our Story. Authenticity to confirm (see manifest).',
    kind: 'editorial',
  },
  {
    slug: 'bhoramdev-family-advert',
    source: `${REFERENCE_DIR}/WhatsApp Image 2026-10-12 at 13.30.46 (2).jpeg`,
    purpose:
      'Advert, wheat field (image D). Mood/art-direction only — AI-generated sack with garbled text; never a product image.',
    kind: 'mood',
  },
  {
    slug: 'bhoramdev-flour-bowl',
    source: `${REFERENCE_DIR}/PHOTO-2026-10-12-13-30-47.jpg`,
    purpose: 'Advert, flour bowl + wheat on dark wood (image E). Editorial/brand mood.',
    kind: 'mood',
  },
  {
    slug: 'flour-bowl-crop',
    source: `${DERIVED_DIR}/flour-bowl-crop.jpg`,
    purpose:
      'Text-free crop of image E (flour bowl, grain, sack). Editorial mood for the story section. AI-generated advert imagery.',
    kind: 'mood',
  },
  {
    slug: 'lunia-range-shelf',
    source: `${REFERENCE_DIR}/lunia-range-shelf.png`,
    purpose:
      'Homepage hero: Lunia range on a wooden shelf (Bhoramdev atta sack/5 kg, Sooji, Maida, Poha). Owner-chosen. AI-generated mood image; small pack text is garbled, so never use as a product image.',
    kind: 'mood',
    widths: [480, 768, 1200],
  },
  {
    slug: 'lunia-sooji-500g-front',
    source: `${REFERENCE_DIR}/PHOTO-2026-10-12-13-30-47 2.jpg`,
    purpose:
      'Sooji 500 g front mockup (image I). Future catalogue — unpublished until confirmed for sale.',
    kind: 'future-catalogue',
  },
  {
    slug: 'lunia-maida-500g-front',
    source: `${REFERENCE_DIR}/WhatsApp Image 2026-10-12 at 13.30.46.jpeg`,
    purpose: 'Maida 500 g front mockup (image J). Future catalogue.',
    kind: 'future-catalogue',
  },
  {
    slug: 'lunia-poha-1kg-front',
    source: `${REFERENCE_DIR}/WhatsApp Image 2026-10-12 at 13.30.45 (3).jpeg`,
    purpose: 'Poha 1 kg front mockup (image K). Future catalogue.',
    kind: 'future-catalogue',
  },
];

/** Reference files that must never be published. Checked by the optimiser and by tests. */
export const EXCLUDED_SOURCES = [
  {
    file: 'WhatsApp Image 2026-10-12 at 13.30.44 (3).jpeg',
    reason: 'Advert featuring public figures — implied endorsement; legal/reputational risk.',
  },
  {
    file: 'WhatsApp Image 2026-10-12 at 13.30.44.jpeg',
    reason: 'Infographic with unverified nutrition values and regulated health claims.',
  },
];

export const DEFAULT_WIDTHS = [480, 768, 1200, 1600];
