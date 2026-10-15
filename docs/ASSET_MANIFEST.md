# Asset manifest

Source of truth in code: `scripts/image-sources.mjs`. Pipeline:

```
images/ (owner drop folder, untracked)
  └─ copied unchanged → assets/reference/          (tracked, except the two excluded files)
        └─ npm run assets:interim → assets/derived/ (interim crops: logo, pack shots)
              └─ npm run images → public/images/<slug>-<width>.{avif,webp}
                                   + src/data/images.json (intrinsic sizes for every variant)
```

Variants are 480 / 768 / 1200 / 1600 px, never upscaled. A source narrower than the next
step also gets a variant at its native width. Every WebP variant is ≤ 150 KB, and
`tests/unit/images.test.ts` enforces this.

## Published (approved for use)

| Slug                      | Source (PLAN §1.2 id)                                             | Kind             | Native px | Variants             | Use                            | Status                                                                                                                                                              |
| ------------------------- | ----------------------------------------------------------------- | ---------------- | --------- | -------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lunia-logo-interim`      | Sooji front mockup `PHOTO-…47 2.jpg` (I) → masked crop            | logo             | 384×312   | 192, 384             | Header / footer                | ⚠️ **INTERIM**: see below                                                                                                                                           |
| `bhoramdev-5kg-pack`      | `WhatsApp … 13.30.44 (1).jpeg` (A) → crop                         | product          | 940×1200  | 480, 768, 940        | Product gallery, featured pack | ⚠️ **INTERIM**: phone photo on a glass table, not a studio pack shot                                                                                                |
| `bhoramdev-5kg-facility`  | `WhatsApp … 13.30.47 copy.jpeg` (B) → crop                        | editorial        | 899×1479  | 480, 768, 899        | Our Story, secondary gallery   | OK                                                                                                                                                                  |
| `facility-gate`           | `WhatsApp … 13.30.47.jpeg` (C)                                    | editorial        | 768×1024  | 480, 768             | Our Story                      | ⚠️ Authenticity check, see risks                                                                                                                                    |
| `bhoramdev-family-advert` | `WhatsApp … 13.30.46 (2).jpeg` (D)                                | mood             | 996×1600  | 480, 768, 996        | Art-direction / mood only      | ⚠️ AI-generated; the large sack has garbled text. **Never a product image**                                                                                         |
| `bhoramdev-flour-bowl`    | `PHOTO-2026-10-12-13-30-47.jpg` (E)                               | mood             | 1254×1254 | 480, 768, 1200, 1254 | Editorial / brand mood         | Contains the "0% Maida · 100% Atta" claim (BUSINESS_INFO #12)                                                                                                       |
| `lunia-range-shelf`       | `assets/reference/lunia-range-shelf.png` (owner-supplied, 12 Oct) | mood             | 1239×864  | 480, 768, 1200       | **Homepage hero**              | ⚠️ AI-generated mood image chosen by owner; small pack text (sack, Poha back) is garbled. Shows Sooji/Maida/Poha before they are on sale. **Never a product image** |
| `lunia-sooji-500g-front`  | `PHOTO-…47 2.jpg` (I)                                             | future-catalogue | 1088×1600 | 480, 768, 1088       | Sooji product (unpublished)    | Render mockup, not a photo                                                                                                                                          |
| `lunia-maida-500g-front`  | `WhatsApp … 13.30.46.jpeg` (J)                                    | future-catalogue | 1088×1600 | 480, 768, 1088       | Maida product (unpublished)    | Render mockup. Colour differs from dieline N                                                                                                                        |
| `lunia-poha-1kg-front`    | `WhatsApp … 13.30.45 (3).jpeg` (K)                                | future-catalogue | 1965×2560 | 480–1600             | Poha product (unpublished)     | Render mockup                                                                                                                                                       |

## Other generated files (public/)

| File                                                     | Built from                                                 | Use                                                                                                     |
| -------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `favicon-32.png`, `apple-touch-icon.png`, `icon-512.png` | Leaf mark from the interim logo crop, on ivory             | Favicons and the Organization JSON-LD logo. ⚠️ Interim, replace when the vector logo arrives            |
| `og-default.jpg` (1200×630)                              | Interim logo + `bhoramdev-5kg-pack` crop on cream          | Default social share image                                                                              |
| `fonts/*.woff2`                                          | `@fontsource` packages (OFL), see `scripts/copy-fonts.mjs` | Self-hosted DM Serif Display (latin), Inter variable (latin), Noto Sans Devanagari 600 (Devanagari + ₹) |

## Reference only (not published)

| File                           | PLAN id                      | Why kept                                                                  |
| ------------------------------ | ---------------------------- | ------------------------------------------------------------------------- |
| `WhatsApp … 13.30.45 (1).jpeg` | L, Sooji dieline             | Manufacturer details, recipe text and nutrition table, all to be verified |
| `WhatsApp … 13.30.45 (2).jpeg` | M, Poha dieline              | Same as L                                                                 |
| `WhatsApp … 13.30.45.jpeg`     | N, Maida dieline (dark blue) | Same as L                                                                 |
| `WhatsApp … 13.30.46 (1).jpeg` | O, Maida front + back 3D     | Back-of-pack reference                                                    |
| `WhatsApp … 13.30.44 (2).jpeg` | H, sans-serif "Lunia®" logo  | Logo reference only. Which mark is official is unconfirmed                |
| `WhatsApp … 13.30.47 (1).jpeg` | I, duplicate                 | Byte-identical to `PHOTO-…47 2.jpg` (SHA-1 `d116d073eb…`)                 |

## Excluded: never published, not committed to Git

| File                           | PLAN id | Reason                                                                                                       |
| ------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------ |
| `WhatsApp … 13.30.44 (3).jpeg` | G       | Advert featuring public figures. It implies endorsement, which is a legal and reputational risk              |
| `WhatsApp … 13.30.44.jpeg`     | F       | Unverified nutrition percentages and regulated health claims ("lowers cholesterol", "promotes heart health") |

Both files are listed in `EXCLUDED_SOURCES`. The optimiser refuses to publish them and a unit test checks that they never appear in `images.json`. They stay in the local `images/` and `assets/reference/` folders but are git-ignored.

## ⚠️ Interim logo: replace before launch

- **What it is:** a rectangular crop of the serif "LUNIA / — FOODS — ™" lockup from the Sooji
  front mockup. The pale, low-saturation background (white plus grey line-art) is converted to transparency by
  `scripts/prepare-interim-assets.mjs`. The mark itself is not redrawn, retyped or recoloured.
- **Limits:** the native width is only 384 px, so it stays sharp up to about 190 px CSS width on 2× screens. It
  has faint light fringing at the letter edges and only works on **light backgrounds** (ivory/cream/white). It is
  not usable on the dark-green footer, where it shows a halo. It is also unsuitable for a favicon at small sizes.
- **Needed:** the master vector logo (SVG/AI/EPS/PDF), confirmation that the serif ™ mark rather than the sans-serif ® mark is
  the official parent-brand logo, and a single-colour/reversed version for dark backgrounds. See BUSINESS_INFO_REQUIRED #1.

## ⚠️ Interim pack shot

`bhoramdev-5kg-pack` is a phone photo: glossy film reflections, a glass-table background and a slight
perspective tilt. The burned-in date stamp ("7 April 2026 at 8:05 am") is cropped out. Proper
background removal is not possible without a studio shot, so it is a crop rather than a cut-out. The plan
calls for a "pack-shot cut-out", so this is ⚠️ partial until professional pack shots (1 kg and 5 kg,
white or transparent background) arrive. See BUSINESS_INFO_REQUIRED #10.

## ⚠️ Facility gate photo: confirm it is unedited

PLAN.md treats image C as a genuine photo with high trust value. Its bottom-right corner has a small
four-point "sparkle" mark of the kind some AI image editors add as a watermark. That may mean the image was
AI-edited or AI-generated. Before it appears on the Our Story page as "our facility", the owner should confirm
that it is an unedited photograph, or supply the original.
