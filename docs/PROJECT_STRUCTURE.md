# Project Structure

```text
savarra-—-safari-lodge-investment/
├── app/
│   ├── globals.css          # Global styles, @font-face declarations, Tailwind CSS v4
│   ├── layout.tsx           # Root layout, SEO metadata, Lenis CSS, GSAP/Lenis CDN scripts
│   └── page.tsx             # Home page rendering <SavarraExperience />
├── components/
│   └── SavarraExperience.tsx # Main 3-section scroll-driven WebGL + GSAP experience
├── hooks/
│   └── use-mobile.ts        # Responsive mobile viewport detection hook
├── lib/
│   ├── proceduralCanvases.ts # Procedural 2D canvas generators (band & wordmark textures)
│   ├── savarraConfig.test.ts # Unit tests for configuration & math helpers
│   ├── savarraConfig.ts      # Breakpoints, timing, eases, colors, asset URLs, seeded RNG
│   ├── slatRenderer.ts       # Custom WebGL slat renderer for layered video/image transitions
│   └── utils.ts              # Shared utility helpers
├── public/
│   └── assets/
│       └── fonts/
│           ├── cormorant-garamond-600-latin.woff2
│           ├── krona-one-400-latin.woff2
│           └── syncopate-700-latin.woff2
├── docs/
│   ├── ARCHITECTURE.md
│   ├── CDN_DEPENDENCIES.md
│   ├── MEDIA_AND_ASSETS.md
│   ├── PROJECT_STRUCTURE.md
│   └── SETUP.md
├── .env.example
├── .eslintrc.json
├── .gitattributes
├── .gitignore
├── CONTRIBUTING.md
├── LICENSE
├── metadata.json
├── next-config.ts / next.config.ts
├── package.json
├── package-lock.json
├── postcss.config.mjs
├── README.md
├── SECURITY.md
└── tsconfig.json
```
