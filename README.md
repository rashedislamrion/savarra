# SAVARRA — Safari Lodge Investment

A scroll-driven, three-section editorial landing page for **SAVARRA**, a private safari lodge investment concept in the Southern Plains, built with **Next.js 15**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **GSAP 3.13**, **Lenis 1.3.15**, and a **custom WebGL slat renderer**.

> **Note:** This repository implements the frontend editorial landing experience only. It does not include backend investment management, booking, payment processing, or database functionality.

---

## Features

- **Scroll-Driven Editorial Experience** — Three-section narrative flow (Hero, Prologue, Why) orchestrated in `components/SavarraExperience.tsx`.
- **Custom WebGL Slat Renderer** — Layered video and image slat transitions rendered on `<canvas>` via `lib/slatRenderer.ts`.
- **GSAP Animation System** — Uses `ScrollTrigger`, `CustomEase`, and `SplitText` (loaded via CDN) for scroll-linked timelines and typographic reveals.
- **Lenis Smooth Scrolling** — Smooth scroll physics synchronized with GSAP `ScrollTrigger`.
- **Procedural Canvas Textures** — Runtime-generated band and wordmark textures via `lib/proceduralCanvases.ts`.
- **Deterministic Seeded RNG** — Park-Miller LCG (`createSeededRng`) in `lib/savarraConfig.ts`.
- **Responsive Layout & Mobile Detection** — Breakpoint-aware rendering (`BP = 992`) and `hooks/use-mobile.ts`.
- **Local Web Fonts** — Self-hosted `.woff2` fonts (`Cormorant Garamond`, `Krona One`, `Syncopate`) in `public/assets/fonts/`.

---

## Tech Stack

- **Framework:** Next.js `15.4.9` (App Router), React `19.2.1`, TypeScript `5.9.3`
- **Styling:** Tailwind CSS `4.1.11`, `tw-animate-css`, `clsx`, `tailwind-merge`
- **Animation & Scroll (CDN):** GSAP `3.13.0` (`ScrollTrigger`, `CustomEase`, `SplitText`), Lenis `1.3.15`
- **Graphics:** Custom WebGL shaders + HTML5 2D Canvas

---

## Documentation

- [Project Structure](docs/PROJECT_STRUCTURE.md)
- [Architecture Overview](docs/ARCHITECTURE.md)
- [Setup & Recovery Guide](docs/SETUP.md)
- [Media & Assets Inventory](docs/MEDIA_AND_ASSETS.md)
- [CDN Dependencies](docs/CDN_DEPENDENCIES.md)

---

## Quick Start

```bash
git clone https://github.com/rashedislamrion/savarra.git
cd savarra
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Build & Validation

```bash
npm run lint        # Run ESLint
npx tsc --noEmit    # TypeScript typecheck
npm run build       # Production build (Next.js)
```

---

## License

Project source code is licensed under the [MIT License](LICENSE). Third-party libraries (including GSAP and Lenis) and external media assets remain subject to their respective licenses.
