# Media and Assets Inventory

This document catalogs all local and external media assets used by **SAVARRA — Safari Lodge Investment**.

---

## 1. Local Assets (Backed Up in Git)

| Asset | Type | Local Path | Used In | Status |
| :--- | :--- | :--- | :--- | :--- |
| Cormorant Garamond (600) | WOFF2 Font | `public/assets/fonts/cormorant-garamond-600-latin.woff2` | `app/globals.css`, `lib/proceduralCanvases.ts` | Local, tracked in Git |
| Krona One (400) | WOFF2 Font | `public/assets/fonts/krona-one-400-latin.woff2` | `app/globals.css` | Local, tracked in Git |
| Syncopate (700) | WOFF2 Font | `public/assets/fonts/syncopate-700-latin.woff2` | `app/globals.css` | Local, tracked in Git |

### Procedural Canvas Textures (Generated at Runtime)
- `buildBandTexture()` in `lib/proceduralCanvases.ts` — Generates the editorial band texture dynamically on an HTML5 `<canvas>`.
- `buildWordmarkTexture()` in `lib/proceduralCanvases.ts` — Generates the SAVARRA wordmark texture dynamically on an HTML5 `<canvas>`.

---

## 2. External Media Assets (`lib/savarraConfig.ts`)

All external video and image assets are configured in `CF_BASE`, `RAW_FILES`, `wrapHiggsImage()`, and `ASSETS` inside `lib/savarraConfig.ts`, and rendered via `components/SavarraExperience.tsx` and `lib/slatRenderer.ts`.

### External Videos (CloudFront: `https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/`)

| Key (`ASSETS`) | File (`RAW_FILES`) | Type | Used In |
| :--- | :--- | :--- | :--- |
| `dolly` | `hf_20261127_075326_45e42d39-00f4-4c74-9c90-5ba233fb43f4.mp4` | MP4 Video | `SavarraExperience.tsx` (Hero / Slat) |
| `herd` | `hf_20261127_075332_3402758d-81b7-4c2f-a15e-4af2c1d39f3b.mp4` | MP4 Video | `SavarraExperience.tsx` (Prologue / Slat) |
| `grow` | `hf_20261127_075342_e4d5673d-dce5-4f3a-bbf6-b954479997e2.mp4` | MP4 Video | `SavarraExperience.tsx` (Slat transitions) |
| `egrets` | `hf_20261127_075346_035c9c3b-fa18-4c20-8e09-5b3ab8ae5c0b.mp4` | MP4 Video | `SavarraExperience.tsx` (Slat transitions) |

### External Images (Proxied via `https://images.higgs.ai/?default=1&output=webp&url=...`)

| Key (`ASSETS`) | Source File (`RAW_FILES`) | Target Width | Used In |
| :--- | :--- | :--- | :--- |
| `plateDesktop` | `hf_20261127_075131_03af1295-d235-4be2-98ac-3762e8b10de0.png` | 2048px | `SavarraExperience.tsx` |
| `plateMobile` | `hf_20261127_075131_03af1295-d235-4be2-98ac-3762e8b10de0.png` | 1400px | `SavarraExperience.tsx` |
| `acacia` | `hf_20261127_075134_28bc20a4-7a98-45c6-8c50-9ab46dfa7187.png` | 2048px | `SavarraExperience.tsx` |
| `hills` | `hf_20261127_090756_1f4f07e2-2ea7-49d7-b623-a0587dd288f5.png` | 2048px | `SavarraExperience.tsx` |
| `ridge` | `hf_20261127_090759_edf571ce-eb55-4986-96dd-4ece3a90470a.png` | 2048px | `SavarraExperience.tsx` |
| `huts` | `hf_20261127_090801_6b5e67c6-077f-4ba6-9179-86abaebda375.png` | 2048px | `SavarraExperience.tsx` |
| `cloud` | `hf_20261127_090805_2a28cc34-c9b1-448e-aba8-6abc89cc2de6.png` | 2048px | `SavarraExperience.tsx` |
| `cards` | `hf_20261127_075144_175f1302-11c1-4f72-b7ef-35320b7d50e1.png` | 2048px | `SavarraExperience.tsx` |

---

## 3. Availability & Licensing Risks
- **External Dependency Risk:** All MP4 videos and PNG/WebP images are hosted on `d8j0ntlcm91z4.cloudfront.net` and `images.higgs.ai`. If those external hosts are taken offline or URLs expire, the WebGL slat canvases will not render those media layers.
- **Licensing:** Ownership and redistribution rights for the external CloudFront/Higgs media are not specified in the repository; therefore, they are referenced by URL rather than committed to Git.
- **Git LFS:** Not required for the current repository because all large video/image assets are externalized and local fonts are small `.woff2` files.
