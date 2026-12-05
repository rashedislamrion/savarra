# Architecture Overview

## 1. Scroll-Driven Editorial Experience
`components/SavarraExperience.tsx` orchestrates a three-section editorial landing page:
1. **Hero Section** — Full-viewport WebGL slat canvas with layered video/image transitions and a procedurally generated wordmark texture.
2. **Prologue Section** — Scroll-triggered `SplitText` editorial quote reveal paired with a WebGL slat canvas and procedural band texture.
3. **Why Section** — Layered landscape/architecture slat composition with interactive/animated investment highlight cards (`card1Ref`, `card2Ref`, `card3Ref`).

## 2. Custom WebGL Slat Renderer (`lib/slatRenderer.ts`)
- `slatCanvas()` initializes a WebGL context on each target `<canvas>` element, compiles shaders, and renders vertical/horizontal slat-masked layers from `<video>` and `<img>` sources.
- `resetSharedVideos()` manages shared video element lifecycle and cleanup on unmount.

## 3. Procedural Canvas Textures (`lib/proceduralCanvases.ts`)
- `buildBandTexture()` — Generates offscreen 2D canvas textures for editorial bands.
- `buildWordmarkTexture()` — Renders the typographic SAVARRA wordmark onto an offscreen canvas for WebGL/compositing use.

## 4. Animation & Smooth Scroll
- **Lenis (`1.3.15`)** provides smooth wheel/touch scrolling synchronized with **GSAP ScrollTrigger (`3.13.0`)**.
- **CustomEase** registers easing curves defined in `EASES` (`lib/savarraConfig.ts`).
- **SplitText** splits editorial copy for staggered reveals.
- **Deterministic RNG:** `createSeededRng()` in `lib/savarraConfig.ts` implements a Park-Miller LCG (`seed = (seed * 16807) % 2147483647`).
