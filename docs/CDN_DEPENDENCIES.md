# CDN Dependencies

**SAVARRA — Safari Lodge Investment** loads its core animation and smooth-scrolling libraries via CDN in `app/layout.tsx` using Next.js `<Script strategy="beforeInteractive" />` and `<link rel="stylesheet" />`.

---

## 1. Loaded Libraries & Exact URLs

| Library | Version | Exact CDN URL | Purpose |
| :--- | :--- | :--- | :--- |
| **Lenis CSS** | `1.3.15` | `https://cdn.jsdelivr.net/npm/lenis@1.3.15/dist/lenis.css` | Smooth scroll base styles |
| **GSAP Core** | `3.13.0` | `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js` | Core animation engine |
| **GSAP ScrollTrigger** | `3.13.0` | `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js` | Scroll-driven timelines & pinning |
| **GSAP CustomEase** | `3.13.0` | `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/CustomEase.min.js` | Custom easing curves (`EASES` in `savarraConfig.ts`) |
| **GSAP SplitText** | `3.13.0` | `https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/SplitText.min.js` | Character/line/word text splitting for editorial reveals |
| **Lenis JS** | `1.3.15` | `https://cdn.jsdelivr.net/npm/lenis@1.3.15/dist/lenis.min.js` | Smooth scrolling controller |

---

## 2. Initialization & Global Synchronization

- **Where initialized:** `components/SavarraExperience.tsx`
- **Polling mechanism:** `waitForCdnGlobals(maxWaitMs = 10000)` polls `window` every `25ms` until `window.gsap`, `window.ScrollTrigger`, `window.CustomEase`, `window.SplitText`, and `window.Lenis` are all defined (or times out after `10000ms` and resolves with `window.gsap` if available).
- **Dependent components:** `components/SavarraExperience.tsx` is the primary consumer of all CDN globals.

---

## 3. Failure Behavior & Licensing Notes

- **If CDN is unavailable:** `waitForCdnGlobals()` will time out after 10 seconds. Scroll-driven GSAP timelines, `SplitText` reveals, and `Lenis` smooth scrolling will not initialize, leaving the page without its scroll choreography.
- **Licensing:**
  - **Lenis** is MIT-licensed.
  - **GSAP** (including `ScrollTrigger`, `CustomEase`, `SplitText`) is subject to the **Standard "No Charge" GSAP License** (free for most commercial and non-commercial uses, with specific terms for multi-developer/resale products). Review [gsap.com/licensing](https://gsap.com/licensing/) before commercial redistribution.
