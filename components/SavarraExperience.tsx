'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ASSETS,
  BP,
  COLORS,
  EASES,
  PROLOGUE_QUOTE,
  TIMING,
  WHY_DESIGN_RECTS,
  computeCardInitialTransform,
  computeCoverCrop,
  createSeededRng,
  designRectToViewportPercent,
} from '@/lib/savarraConfig';
import { buildBandTexture, buildWordmarkTexture } from '@/lib/proceduralCanvases';
import {
  resetSharedVideos,
  slatCanvas,
  type SlatCanvasHandle,
  type SlatLayerInput,
} from '@/lib/slatRenderer';

interface SavarraWindow extends Window {
  gsap?: any;
  ScrollTrigger?: any;
  CustomEase?: any;
  SplitText?: any;
  Lenis?: any;
}

function waitForCdnGlobals(maxWaitMs = 10000): Promise<SavarraWindow | null> {
  return new Promise((resolve) => {
    const start = performance.now();
    const check = () => {
      const w = window as unknown as SavarraWindow;
      if (w.gsap && w.ScrollTrigger && w.CustomEase && w.SplitText && w.Lenis) {
        resolve(w);
        return;
      }
      if (performance.now() - start >= maxWaitMs) {
        resolve(w.gsap ? w : null);
        return;
      }
      window.setTimeout(check, 25);
    };
    check();
  });
}

export default function SavarraExperience() {
  const rootRef = useRef<HTMLDivElement>(null);
  const heroAreaRef = useRef<HTMLElement>(null);
  const heroWrapRef = useRef<HTMLDivElement>(null);
  const heroStageRef = useRef<HTMLDivElement>(null);
  const heroVideoCanvasRef = useRef<HTMLCanvasElement>(null);
  const wordmarkCanvasRef = useRef<HTMLCanvasElement>(null);
  const introBgCanvasRef = useRef<HTMLCanvasElement>(null);
  const introOverCanvasRef = useRef<HTMLCanvasElement>(null);
  const prologueSectionRef = useRef<HTMLElement>(null);
  const prologueCanvasRef = useRef<HTMLCanvasElement>(null);
  const bandCanvasRef = useRef<HTMLCanvasElement>(null);
  const whySectionRef = useRef<HTMLElement>(null);
  const whyCanvasRef = useRef<HTMLCanvasElement>(null);
  const whyTitleBlockRef = useRef<HTMLDivElement>(null);
  const card1Ref = useRef<HTMLAnchorElement>(null);
  const card2Ref = useRef<HTMLAnchorElement>(null);
  const card3Ref = useRef<HTMLAnchorElement>(null);

  const [soundOff, setSoundOff] = useState(false);
  const [soundOnLight, setSoundOnLight] = useState(false);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const cleanups: Array<() => void> = [];
    const slatHandles: SlatCanvasHandle[] = [];
    const splitInstances: Array<{ revert: () => void }> = [];
    const flightObservers: IntersectionObserver[] = [];

    const initialDesktop = window.innerWidth >= BP;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Crossing the 992px breakpoint reloads the page
    const onBreakpointResize = () => {
      const nowDesktop = window.innerWidth >= BP;
      if (nowDesktop !== initialDesktop) {
        window.location.reload();
      }
    };
    window.addEventListener('resize', onBreakpointResize);
    cleanups.push(() => window.removeEventListener('resize', onBreakpointResize));

    async function boot() {
      const win = await waitForCdnGlobals();
      if (cancelled || !win || !win.gsap) return;

      // Wait for all three self-hosted fonts before initializing canvas wordmark & SplitText
      if (document.fonts && typeof document.fonts.load === 'function') {
        await Promise.allSettled([
          document.fonts.load('700 100px Syncopate'),
          document.fonts.load('600 40px "Cormorant Garamond"'),
          document.fonts.load('20px "Krona One"'),
        ]);
      }
      if (cancelled) return;

      const { gsap, ScrollTrigger, CustomEase, SplitText, Lenis } = win;
      gsap.registerPlugin(ScrollTrigger, CustomEase, SplitText);
      gsap.config({ nullTargetWarn: false });

      CustomEase.create('InOut', EASES.InOut);
      CustomEase.create('Out', EASES.Out);
      CustomEase.create('In', EASES.In);

      // ======================================================================
      // Lenis smooth scroll (disabled on prefers-reduced-motion: reduce)
      // ======================================================================
      let lenis: any = null;
      if (!reducedMotion && Lenis) {
        lenis = new Lenis({
          duration: 1.2,
          smoothWheel: true,
          touchMultiplier: 2,
          easing: (t: number) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
          infinite: false,
          autoRaf: false,
        });

        const onLenisScroll = () => ScrollTrigger.update();
        lenis.on('scroll', onLenisScroll);

        const tickerFn = (t: number) => lenis.raf(t * 1000);
        gsap.ticker.add(tickerFn);
        gsap.ticker.lagSmoothing(0);

        cleanups.push(() => {
          gsap.ticker.remove(tickerFn);
          lenis.destroy();
        });
      }

      // In-page # links route smoothly through Lenis
      const onAnchorClick = (e: MouseEvent) => {
        const targetEl = (e.target as HTMLElement | null)?.closest('a[href^="#"]');
        if (!targetEl) return;
        const href = targetEl.getAttribute('href');
        if (!href || href.length < 2) return;
        const dest = href === '#top' ? 0 : document.querySelector(href);
        if (dest === null) return;
        e.preventDefault();
        if (lenis) {
          lenis.scrollTo(dest, { duration: 1.6 });
        } else if (dest === 0) {
          window.scrollTo({ top: 0 });
        } else {
          (dest as HTMLElement).scrollIntoView();
        }
      };
      document.addEventListener('click', onAnchorClick);
      cleanups.push(() => document.removeEventListener('click', onAnchorClick));

      // Sound icon switches to ink color while section 3 is on screen
      if (whySectionRef.current) {
        const soundTrigger = ScrollTrigger.create({
          trigger: whySectionRef.current,
          start: 'top 92%',
          end: 'bottom top',
          onEnter: () => setSoundOnLight(true),
          onEnterBack: () => setSoundOnLight(true),
          onLeave: () => setSoundOnLight(false),
          onLeaveBack: () => setSoundOnLight(false),
        });
        cleanups.push(() => soundTrigger.kill());
      }

      const gsapCtx = gsap.context(() => {
        // ====================================================================
        // 1. initScrollVideo
        // ====================================================================
        function initScrollVideo() {
          const canvas = heroVideoCanvasRef.current;
          const area = heroAreaRef.current;
          if (!canvas || !area || !initialDesktop) return;

          const ctx = canvas.getContext('2d');
          if (!ctx) return;

          const TOTAL_FRAMES = 120;
          const blobs: Array<Blob | null> = new Array(TOTAL_FRAMES).fill(null);
          const bitmaps: Array<ImageBitmap | null> = new Array(TOTAL_FRAMES).fill(null);
          const decoding = new Set<number>();

          let posterImg: HTMLImageElement | null = null;
          let currentFrameIdx = 0;

          function sizeCanvas() {
            if (!canvas) return;
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const rect = canvas.getBoundingClientRect();
            const w = Math.max(1, Math.round(rect.width * dpr));
            const h = Math.max(1, Math.round(rect.height * dpr));
            if (canvas.width !== w || canvas.height !== h) {
              canvas.width = w;
              canvas.height = h;
            }
          }

          function paintCover(
            source: CanvasImageSource,
            srcW: number,
            srcH: number,
            cropTop = 0,
            cropHeight = 1,
          ) {
            if (!canvas || !ctx || srcW <= 0 || srcH <= 0) return;
            const cw = canvas.width;
            const ch = canvas.height;
            if (cw <= 0 || ch <= 0) return;
            const crop = computeCoverCrop(srcW, srcH, cw, ch, cropTop, cropHeight);
            ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, cw, ch);
          }

          function paintPoster() {
            if (posterImg && posterImg.complete && posterImg.naturalWidth > 0) {
              paintCover(
                posterImg,
                posterImg.naturalWidth,
                posterImg.naturalHeight,
                40 / 2048,
                1152 / 2048,
              );
            }
          }

          function findNearestAvailable(target: number): number {
            if (blobs[target]) return target;
            for (let delta = 1; delta < TOTAL_FRAMES; delta++) {
              if (target - delta >= 0 && blobs[target - delta]) return target - delta;
              if (target + delta < TOTAL_FRAMES && blobs[target + delta]) return target + delta;
            }
            return -1;
          }

          function drawNearestFrame(index: number) {
            currentFrameIdx = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(index)));
            const nearest = findNearestAvailable(currentFrameIdx);
            if (nearest === -1) {
              paintPoster();
              return;
            }
            const bmp = bitmaps[nearest];
            if (bmp) {
              paintCover(bmp, bmp.width, bmp.height, 0, 1);
              return;
            }
            const blob = blobs[nearest];
            if (blob && !decoding.has(nearest) && typeof createImageBitmap === 'function') {
              decoding.add(nearest);
              createImageBitmap(blob)
                .then((decoded) => {
                  decoding.delete(nearest);
                  if (cancelled) {
                    decoded.close();
                    return;
                  }
                  bitmaps[nearest] = decoded;
                  if (Math.abs(nearest - currentFrameIdx) <= 2) {
                    paintCover(decoded, decoded.width, decoded.height, 0, 1);
                  }
                })
                .catch(() => {
                  decoding.delete(nearest);
                });
            }
          }

          // Paint poster immediately
          sizeCanvas();
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.referrerPolicy = 'no-referrer';
          img.onload = () => {
            if (cancelled) return;
            posterImg = img;
            drawNearestFrame(currentFrameIdx);
          };
          img.src = ASSETS.plateDesktop;

          const ro = new ResizeObserver(() => {
            sizeCanvas();
            drawNearestFrame(currentFrameIdx);
          });
          ro.observe(canvas);
          cleanups.push(() => {
            ro.disconnect();
            for (const bmp of bitmaps) {
              if (bmp) bmp.close();
            }
          });

          if (reducedMotion) return;

          // Load dolly clip, play once muted, and cache 120 JPEG blobs at 24fps
          const dolly = document.createElement('video');
          dolly.crossOrigin = 'anonymous';
          dolly.muted = true;
          dolly.playsInline = true;
          dolly.setAttribute('muted', '');
          dolly.setAttribute('playsinline', '');
          dolly.preload = 'auto';
          dolly.src = ASSETS.dolly;

          const grabCanvas = document.createElement('canvas');
          grabCanvas.width = 1280;
          grabCanvas.height = 720;
          const grabCtx = grabCanvas.getContext('2d');

          let stopCaching = false;
          const rVFC = (
            dolly as HTMLVideoElement & {
              requestVideoFrameCallback?: (
                cb: (now: number, meta: { mediaTime: number }) => void,
              ) => number;
            }
          ).requestVideoFrameCallback;

          const captureFrame = (mediaTime: number) => {
            if (stopCaching || cancelled || !grabCtx || dolly.readyState < 2) return;
            const idx = Math.max(0, Math.min(TOTAL_FRAMES - 1, Math.round(mediaTime * 24)));
            if (!blobs[idx]) {
              grabCtx.drawImage(dolly, 0, 0, 1280, 720);
              grabCanvas.toBlob(
                (blob) => {
                  if (!blob || cancelled) return;
                  blobs[idx] = blob;
                  if (idx === currentFrameIdx) {
                    drawNearestFrame(currentFrameIdx);
                  }
                },
                'image/jpeg',
                0.9,
              );
            }
          };

          if (typeof rVFC === 'function') {
            const onVideoFrame = (_now: number, meta: { mediaTime: number }) => {
              if (stopCaching || cancelled) return;
              captureFrame(meta.mediaTime);
              if (!dolly.ended) {
                rVFC.call(dolly, onVideoFrame);
              }
            };
            rVFC.call(dolly, onVideoFrame);
          } else {
            const onTimeUpdate = () => captureFrame(dolly.currentTime);
            dolly.addEventListener('timeupdate', onTimeUpdate);
          }

          dolly.addEventListener(
            'ended',
            () => {
              stopCaching = true;
              dolly.pause();
            },
            { once: true },
          );

          const startPlay = () => {
            const p = dolly.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          };
          if (dolly.readyState >= 2) {
            startPlay();
          } else {
            dolly.addEventListener('canplay', startPlay, { once: true });
          }

          cleanups.push(() => {
            stopCaching = true;
            dolly.pause();
            dolly.src = '';
          });

          // Scrub through frames 0..119
          const scrubState = { f: 0 };
          gsap.to(scrubState, {
            f: 119,
            snap: 'f',
            ease: 'none',
            scrollTrigger: {
              trigger: area,
              start: 'top top',
              end: '75% bottom',
              scrub: 0.25,
            },
            onUpdate: () => {
              drawNearestFrame(scrubState.f);
            },
          });
        }

        // ====================================================================
        // 2. initHeroMotion
        // ====================================================================
        function initHeroMotion() {
          const area = heroAreaRef.current;
          const heroW = heroWrapRef.current;
          const heroS = heroStageRef.current;
          const wordmarkCanvas = wordmarkCanvasRef.current;
          if (!area || !heroW || !heroS) return;

          // Giant SAVARRA wordmark slat canvas
          if (wordmarkCanvas) {
            const cols = initialDesktop ? 240 : 150;
            const wmTexture = buildWordmarkTexture(cols);
            const wmLayer: SlatLayerInput = {
              type: 'canvas',
              el: wmTexture,
              cut: 0,
              config: {
                xSquares: cols,
                ySquares: 60,
                blackPoint: 255.6,
                whitePoint: reducedMotion ? 0 : 255.5,
                bgOpacity: 0,
                fillOpacity: 1,
              },
            };
            const wmHandle = slatCanvas(wordmarkCanvas, [wmLayer], {
              bg: COLORS.dark,
              fill: COLORS.cream,
              reducedMotion,
            });
            slatHandles.push(wmHandle);

            if (!reducedMotion) {
              gsap.to(wmLayer.config, {
                whitePoint: 0,
                duration: 1.6,
                delay: 0.35,
                ease: 'Out',
              });
            }
          }

          if (reducedMotion) return;

          // Load animations
          const heroLabel = area.querySelector('.hero-label');
          if (heroLabel) {
            const split = new SplitText(heroLabel, { type: 'words' });
            splitInstances.push(split);
            gsap.from(split.words, {
              scale: 0,
              opacity: 0,
              yPercent: gsap.utils.wrap([-150, 75, -75, 150]),
              duration: TIMING.durL,
              delay: 0.25,
              stagger: { each: 0.025, from: 'random' },
              ease: 'Out',
            });
          }

          const navAndInfo = area.querySelectorAll('.hero-nav, .hero-info');
          if (navAndInfo.length) {
            gsap.from(navAndInfo, {
              yPercent: 60,
              opacity: 0,
              duration: TIMING.durL,
              delay: 0.3,
              stagger: TIMING.stagger,
              ease: 'Out',
            });
          }

          const badge = area.querySelector('.hero-badge');
          if (badge) {
            gsap.from(badge, {
              scale: 0,
              rotate: -25,
              opacity: 0,
              duration: TIMING.durL,
              delay: 0.5,
              ease: 'Out',
            });
          }

          // Scroll motion
          const heroLiftTargets = area.querySelectorAll('.hero-label, .wordmark-w');
          if (initialDesktop) {
            gsap.to(heroLiftTargets, {
              yPercent: -100,
              scale: 0.5,
              opacity: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: area,
                start: 'top top',
                end: '50% bottom',
                scrub: 0.25,
              },
            });

            const shrinkTl = gsap.timeline({
              scrollTrigger: {
                trigger: area,
                start: '70% bottom',
                end: 'bottom bottom',
                scrub: 1,
              },
            });
            shrinkTl.to(heroW, { scale: 0.3, ease: 'Out', duration: 1 }, 0);
            shrinkTl.to(heroS, { opacity: 0, ease: 'none', duration: 1 / 3 }, 0);
          } else {
            gsap.to(heroLiftTargets, {
              yPercent: -60,
              opacity: 0,
              ease: 'none',
              scrollTrigger: {
                trigger: area,
                start: 'top top',
                end: '50% bottom',
                scrub: 0.25,
              },
            });

            const shrinkTl = gsap.timeline({
              scrollTrigger: {
                trigger: area,
                start: '50% bottom',
                end: 'bottom bottom',
                scrub: 1,
              },
            });
            shrinkTl.to(heroW, { scale: 0.55, ease: 'Out', duration: 1 }, 0);
            shrinkTl.to(heroS, { opacity: 0, ease: 'none', duration: 0.4 }, 0);
          }
        }

        // Helper: gate a GSAP timeline to play only while element intersects viewport
        function gateTimelineOnVisible(el: Element, tl: any) {
          if (reducedMotion) {
            tl.pause(0);
            return;
          }
          tl.pause();
          const io = new IntersectionObserver(
            (entries) => {
              for (const entry of entries) {
                if (entry.target !== el) continue;
                if (entry.isIntersecting) {
                  tl.play();
                } else {
                  tl.pause();
                }
              }
            },
            { rootMargin: '10% 0px 10% 0px' },
          );
          io.observe(el);
          flightObservers.push(io);
        }

        // ====================================================================
        // 3. initScenes (.intro-over, .intro-bg, #prologue, .band-strip)
        // ====================================================================
        function initScenes() {
          const introOverCanvas = introOverCanvasRef.current;
          const introBgCanvas = introBgCanvasRef.current;
          const prologueCanvas = prologueCanvasRef.current;
          const prologueSection = prologueSectionRef.current;
          const bandCanvas = bandCanvasRef.current;

          // --- .intro-over slat scene ---
          if (introOverCanvas && introOverCanvas.parentElement) {
            const hillsLayer: SlatLayerInput = {
              type: 'image',
              src: ASSETS.hills,
              cut: 0.003,
              config: {
                x: 0,
                y: '40%',
                width: '100%',
                height: '60%',
                blackPoint: reducedMotion ? 45 : 25,
                whitePoint: reducedMotion ? 175 : 200,
              },
            };
            const hutsLayer: SlatLayerInput = {
              type: 'image',
              src: ASSETS.huts,
              config: {
                x: '56%',
                y: '66%',
                width: '14%',
                height: '12%',
                blackPoint: reducedMotion ? 75 : 25,
                whitePoint: reducedMotion ? 150 : 200,
              },
            };
            const acaciaLayer: SlatLayerInput = {
              type: 'image',
              src: ASSETS.acacia,
              config: {
                x: '70%',
                y: '42%',
                width: '43.5%',
                height: '52%',
                blackPoint: 55,
                whitePoint: 175,
                xSquares: 150,
                ySquares: 100,
              },
            };
            const herdLayer: SlatLayerInput = {
              type: 'video',
              src: ASSETS.herd,
              loop: true,
              config: {
                x: 0,
                y: '72%',
                width: '72%',
                height: '32%',
                blackPoint: 15,
                whitePoint: 255,
                xSquares: 200,
                ySquares: 150,
              },
            };
            const cloudLayer: SlatLayerInput = {
              type: 'image',
              src: ASSETS.cloud,
              config: {
                x: '5%',
                y: '25%',
                width: '65%',
                height: '45vw',
                gamma: 0.55,
                blackPoint: 25,
                whitePoint: 255,
              },
            };
            const egretsW = initialDesktop ? '33.33%' : '66.66%';
            const egretsH = initialDesktop ? '33.33vw' : '66.66vw';
            const egretsStartX = reducedMotion
              ? '28%'
              : initialDesktop
                ? '-33.33%'
                : '-66.66%';
            const egretsLayer: SlatLayerInput = {
              type: 'video',
              src: ASSETS.egrets,
              loop: true,
              config: {
                x: egretsStartX,
                y: '30%',
                width: egretsW,
                height: egretsH,
                blackPoint: 255,
                whitePoint: 0,
              },
            };

            const overLayers: SlatLayerInput[] = initialDesktop
              ? [hillsLayer, hutsLayer, acaciaLayer, herdLayer, cloudLayer, egretsLayer]
              : [hillsLayer, hutsLayer, herdLayer, egretsLayer];

            slatHandles.push(
              slatCanvas(introOverCanvas, overLayers, {
                bg: COLORS.sand,
                fill: COLORS.dark,
                reducedMotion,
              }),
            );

            if (!reducedMotion) {
              const overTrigger = introOverCanvas.parentElement;
              const levelsTl = gsap.timeline({
                scrollTrigger: {
                  trigger: overTrigger,
                  start: '50% bottom',
                  end: 'bottom top',
                  scrub: true,
                },
              });
              levelsTl.to(hillsLayer.config, { blackPoint: 45, whitePoint: 175, ease: 'none' }, 0);
              levelsTl.to(hutsLayer.config, { blackPoint: 75, whitePoint: 150, ease: 'none' }, 0);

              if (initialDesktop) {
                gsap.to(cloudLayer.config, {
                  x: '-30%',
                  ease: 'none',
                  scrollTrigger: {
                    trigger: overTrigger,
                    start: 'top bottom',
                    end: 'bottom 50%',
                    scrub: true,
                  },
                });
              }

              const egretTl = gsap.timeline({ repeat: -1, delay: 5, repeatDelay: 5 });
              egretTl.to(egretsLayer.config, { x: '100%', duration: 5, ease: 'none' });
              gateTimelineOnVisible(overTrigger, egretTl);
            }
          }

          // --- .intro-bg slat scene (desktop only) ---
          if (initialDesktop && introBgCanvas && introBgCanvas.parentElement) {
            const ridgeLayer: SlatLayerInput = {
              type: 'image',
              src: ASSETS.ridge,
              config: {
                x: 0,
                y: '45%',
                width: '100%',
                height: '60%',
                blackPoint: 0,
                whitePoint: 255,
              },
            };
            const bgCloudLayer: SlatLayerInput = {
              type: 'image',
              src: ASSETS.cloud,
              flipX: true,
              config: {
                x: '30%',
                y: 0,
                width: '65%',
                height: '45vw',
                gamma: 0.55,
                blackPoint: 25,
                whitePoint: 255,
              },
            };
            const bgEgretsLayer: SlatLayerInput = {
              type: 'video',
              src: ASSETS.egrets,
              loop: true,
              config: {
                x: reducedMotion ? '52%' : '-33.33%',
                y: 0,
                width: '33.33%',
                height: '33.33vw',
                blackPoint: 255,
                whitePoint: 0,
              },
            };

            slatHandles.push(
              slatCanvas(introBgCanvas, [ridgeLayer, bgCloudLayer, bgEgretsLayer], {
                bg: COLORS.sand,
                fill: COLORS.dark,
                reducedMotion,
              }),
            );

            if (!reducedMotion) {
              const bgTrigger = introBgCanvas.parentElement;
              gsap.to(bgCloudLayer.config, {
                x: '60%',
                ease: 'none',
                scrollTrigger: {
                  trigger: bgTrigger,
                  start: 'top bottom',
                  end: 'bottom 50%',
                  scrub: true,
                },
              });

              const bgEgretTl = gsap.timeline({ repeat: -1, delay: 5, repeatDelay: 5 });
              bgEgretTl.to(bgEgretsLayer.config, { x: '100%', duration: 5, ease: 'none' });
              gateTimelineOnVisible(bgTrigger, bgEgretTl);
            }
          }

          // --- Section 2 Prologue slat scene ---
          if (prologueCanvas && prologueSection) {
            const leftTree: SlatLayerInput = {
              type: 'video',
              src: ASSETS.grow,
              loop: false,
              config: initialDesktop
                ? {
                    x: '-8%',
                    y: '8%',
                    width: '36%',
                    height: '90%',
                    xSquares: 125,
                    ySquares: 150,
                    blackPoint: 200,
                    whitePoint: 25,
                  }
                : {
                    x: '-22%',
                    y: '52%',
                    width: '70%',
                    height: '48%',
                    xSquares: 125,
                    ySquares: 150,
                    blackPoint: 200,
                    whitePoint: 25,
                  },
            };

            const rightTree: SlatLayerInput = {
              type: 'video',
              src: ASSETS.grow,
              loop: false,
              flipX: true,
              config: initialDesktop
                ? {
                    x: '62%',
                    y: '40%',
                    width: '24%',
                    height: '58%',
                    xSquares: 125,
                    ySquares: 150,
                    blackPoint: 200,
                    whitePoint: 25,
                  }
                : {
                    x: '52%',
                    y: '64%',
                    width: '52%',
                    height: '36%',
                    xSquares: 125,
                    ySquares: 150,
                    blackPoint: 200,
                    whitePoint: 25,
                  },
            };

            const proHerd: SlatLayerInput = {
              type: 'video',
              src: ASSETS.herd,
              loop: true,
              config: initialDesktop
                ? {
                    x: '8%',
                    y: '52%',
                    width: '50%',
                    height: '38%',
                    xSquares: 200,
                    ySquares: 120,
                    blackPoint: 200,
                    whitePoint: 25,
                  }
                : {
                    x: '-4%',
                    y: '72%',
                    width: '92%',
                    height: '26%',
                    xSquares: 200,
                    ySquares: 120,
                    blackPoint: 200,
                    whitePoint: 25,
                  },
            };

            const proEgrets: SlatLayerInput = {
              type: 'video',
              src: ASSETS.egrets,
              loop: true,
              config: initialDesktop
                ? {
                    x: reducedMotion ? '38%' : '-20%',
                    y: '39%',
                    width: '20%',
                    height: '20vw',
                    xSquares: 140,
                    ySquares: 140,
                    blackPoint: 255,
                    whitePoint: 0,
                  }
                : {
                    x: reducedMotion ? '25%' : '-50%',
                    y: '40%',
                    width: '50%',
                    height: '50vw',
                    xSquares: 140,
                    ySquares: 140,
                    blackPoint: 255,
                    whitePoint: 0,
                  },
            };

            slatHandles.push(
              slatCanvas(prologueCanvas, [leftTree, rightTree, proHerd, proEgrets], {
                bg: COLORS.dark,
                fill: COLORS.cream,
                reducedMotion,
              }),
            );

            if (!reducedMotion) {
              const flightTl = gsap.timeline({ repeat: -1, repeatDelay: 2 });
              flightTl.to(proEgrets.config, {
                x: '100%',
                duration: initialDesktop ? 7 : 5,
                ease: 'none',
              });
              gateTimelineOnVisible(prologueSection, flightTl);
            }
          }

          // --- Band strip slat transition ---
          if (bandCanvas) {
            const bandTex = buildBandTexture();
            const bandLayer: SlatLayerInput = {
              type: 'canvas',
              el: bandTex,
              cut: 0,
              config: {
                x: 0,
                y: 0,
                width: '100%',
                height: '100%',
                xSquares: 150,
                ySquares: 40,
                blackPoint: 255,
                whitePoint: 0,
                bgOpacity: 1,
                fillOpacity: 1,
              },
            };
            slatHandles.push(
              slatCanvas(bandCanvas, [bandLayer], {
                bg: COLORS.dark,
                fill: COLORS.stage,
                reducedMotion,
              }),
            );
          }
        }

        // ====================================================================
        // 4. initWhy (Section 3 — Why Savarra captivates)
        // ====================================================================
        function initWhy() {
          const section = whySectionRef.current;
          const canvas = whyCanvasRef.current;
          const titleBlock = whyTitleBlockRef.current;
          const cards = [card1Ref.current, card2Ref.current, card3Ref.current].filter(
            (el): el is HTMLAnchorElement => Boolean(el),
          );
          if (!section || !canvas) return;

          const startLevels = reducedMotion
            ? {
                egrets: { blackPoint: 200, whitePoint: 55 },
                trees: { blackPoint: 30, whitePoint: 235 },
              }
            : {
                egrets: { blackPoint: 256, whitePoint: 255 },
                trees: { blackPoint: 256, whitePoint: 255 },
              };

          const computeDesktopRects = () => {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            return {
              egrets: designRectToViewportPercent(WHY_DESIGN_RECTS.egrets, vw, vh),
              topAcacia: designRectToViewportPercent(WHY_DESIGN_RECTS.topAcacia, vw, vh),
              bottomAcacia: designRectToViewportPercent(WHY_DESIGN_RECTS.bottomAcacia, vw, vh),
            };
          };

          const dRects = computeDesktopRects();

          const whyEgrets: SlatLayerInput = {
            type: 'video',
            src: ASSETS.egrets,
            loop: true,
            config: initialDesktop
              ? {
                  x: reducedMotion ? dRects.egrets.x : `-${dRects.egrets.wNum}%`,
                  y: dRects.egrets.y,
                  width: dRects.egrets.width,
                  height: dRects.egrets.height,
                  xSquares: 140,
                  ySquares: 140,
                  blackPoint: startLevels.egrets.blackPoint,
                  whitePoint: startLevels.egrets.whitePoint,
                  bgOpacity: 0,
                }
              : {
                  x: '52%',
                  y: '0%',
                  width: '46%',
                  height: '18%',
                  xSquares: 140,
                  ySquares: 140,
                  blackPoint: startLevels.egrets.blackPoint,
                  whitePoint: startLevels.egrets.whitePoint,
                  bgOpacity: 0,
                },
          };

          const topAcacia: SlatLayerInput = {
            type: 'image',
            src: ASSETS.acacia,
            flipX: true,
            config: initialDesktop
              ? {
                  x: dRects.topAcacia.x,
                  y: dRects.topAcacia.y,
                  width: dRects.topAcacia.width,
                  height: dRects.topAcacia.height,
                  gamma: 0.6,
                  xSquares: 170,
                  ySquares: 150,
                  blackPoint: startLevels.trees.blackPoint,
                  whitePoint: startLevels.trees.whitePoint,
                  bgOpacity: 0,
                }
              : {
                  x: '62%',
                  y: '1%',
                  width: '34%',
                  height: '13%',
                  gamma: 0.6,
                  xSquares: 170,
                  ySquares: 150,
                  blackPoint: startLevels.trees.blackPoint,
                  whitePoint: startLevels.trees.whitePoint,
                  bgOpacity: 0,
                },
          };

          const bottomAcacia: SlatLayerInput = {
            type: 'image',
            src: ASSETS.acacia,
            config: initialDesktop
              ? {
                  x: dRects.bottomAcacia.x,
                  y: dRects.bottomAcacia.y,
                  width: dRects.bottomAcacia.width,
                  height: dRects.bottomAcacia.height,
                  gamma: 0.6,
                  xSquares: 170,
                  ySquares: 150,
                  blackPoint: startLevels.trees.blackPoint,
                  whitePoint: startLevels.trees.whitePoint,
                  bgOpacity: 0,
                }
              : {
                  x: '2%',
                  y: '86%',
                  width: '30%',
                  height: '12%',
                  gamma: 0.6,
                  xSquares: 170,
                  ySquares: 150,
                  blackPoint: startLevels.trees.blackPoint,
                  whitePoint: startLevels.trees.whitePoint,
                  bgOpacity: 0,
                },
          };

          slatHandles.push(
            slatCanvas(canvas, [topAcacia, bottomAcacia, whyEgrets], {
              bg: COLORS.stage,
              fill: COLORS.slatInk,
              reducedMotion,
            }),
          );

          // Recompute desktop rects live on resize
          if (initialDesktop) {
            const onWhyResize = () => {
              const r = computeDesktopRects();
              whyEgrets.config.y = r.egrets.y;
              whyEgrets.config.width = r.egrets.width;
              whyEgrets.config.height = r.egrets.height;
              if (reducedMotion) whyEgrets.config.x = r.egrets.x;

              topAcacia.config.x = r.topAcacia.x;
              topAcacia.config.y = r.topAcacia.y;
              topAcacia.config.width = r.topAcacia.width;
              topAcacia.config.height = r.topAcacia.height;

              bottomAcacia.config.x = r.bottomAcacia.x;
              bottomAcacia.config.y = r.bottomAcacia.y;
              bottomAcacia.config.width = r.bottomAcacia.width;
              bottomAcacia.config.height = r.bottomAcacia.height;
            };
            window.addEventListener('resize', onWhyResize);
            cleanups.push(() => window.removeEventListener('resize', onWhyResize));
          }

          if (reducedMotion) return;

          // Egrets flight across section 3 viewport
          if (initialDesktop) {
            const whyEgretTl = gsap.timeline({ repeat: -1, repeatDelay: 2 });
            whyEgretTl.fromTo(
              whyEgrets.config,
              { x: () => `-${computeDesktopRects().egrets.wNum}%` },
              { x: '100%', duration: 7, ease: 'none' },
            );
            gateTimelineOnVisible(section, whyEgretTl);
          }

          // Slat draw-in levels
          const drawTl = gsap.timeline({
            scrollTrigger: {
              trigger: section,
              start: 'top 80%',
              end: initialDesktop ? 'top -60%' : 'top 10%',
              scrub: true,
            },
          });
          drawTl.to(
            whyEgrets.config,
            { blackPoint: 200, whitePoint: 55, ease: 'none' },
            0,
          );
          drawTl.to(
            [topAcacia.config, bottomAcacia.config],
            { blackPoint: 30, whitePoint: 235, ease: 'none' },
            0,
          );

          if (initialDesktop) {
            // Title scale 0 -> 1
            if (titleBlock) {
              gsap.fromTo(
                titleBlock,
                { scale: 0 },
                {
                  scale: 1,
                  ease: 'InOut',
                  scrollTrigger: {
                    trigger: section,
                    start: 'top 70%',
                    end: 'top -40%',
                    scrub: true,
                  },
                },
              );
            }

            // Cards seeded fly-in timeline from "top top" to "bottom bottom"
            const rng = createSeededRng(3);
            const vw = window.innerWidth;
            const cardsTl = gsap.timeline({
              scrollTrigger: {
                trigger: section,
                start: 'top top',
                end: 'bottom bottom',
                scrub: true,
              },
            });

            cards.forEach((card, i) => {
              const cardRect = card.getBoundingClientRect();
              const initial = computeCardInitialTransform(i, vw, cardRect.left, rng);
              cardsTl.fromTo(
                card,
                {
                  x: initial.x,
                  xPercent: initial.xPercent,
                  yPercent: initial.yPercent,
                  rotation: initial.rotation,
                },
                {
                  x: 0,
                  xPercent: 0,
                  yPercent: 0,
                  rotation: 0,
                  ease: 'Out',
                  duration: 1,
                },
                i * 0.45,
              );
            });

            // Final 0.35 hold
            cardsTl.to({}, { duration: 0.35 });
          } else {
            // Mobile stacked 3D flip reveal per card
            cards.forEach((card) => {
              gsap.from(card, {
                scale: 0,
                rotateY: -90,
                rotate: -25,
                transformPerspective: 1000,
                duration: TIMING.durL,
                delay: TIMING.delayReveal,
                ease: 'Out',
                scrollTrigger: {
                  trigger: card,
                  start: 'top 90%',
                  toggleActions: 'play none none reset',
                },
              });
            });
          }
        }

        // ====================================================================
        // 5. initText (Prologue quote char highlight + word-pop labels)
        // ====================================================================
        function initText() {
          if (reducedMotion) return;

          const quoteEl = prologueSectionRef.current?.querySelector('.prologue-quote');
          if (quoteEl) {
            const split = new SplitText(quoteEl, { type: 'words,chars' });
            splitInstances.push(split);
            gsap.from(split.chars, {
              opacity: 0.1,
              stagger: TIMING.stagger,
              ease: 'Out',
              scrollTrigger: {
                trigger: quoteEl,
                start: 'top 75%',
                end: 'bottom 60%',
                scrub: true,
              },
            });
          }

          const popTargets = rootRef.current?.querySelectorAll('.word-pop-target');
          popTargets?.forEach((el) => {
            const split = new SplitText(el, { type: 'words' });
            splitInstances.push(split);
            gsap.from(split.words, {
              scale: 0,
              opacity: 0,
              yPercent: gsap.utils.wrap([-150, 75, -75, 150]),
              duration: TIMING.durL,
              stagger: { each: 0.025, from: 'random' },
              ease: 'Out',
              scrollTrigger: {
                trigger: el,
                start: 'top bottom',
                once: true,
              },
            });
          });
        }

        // ====================================================================
        // 6. initMagnetic (MENU, CONSULTATION, badge; hover-capable devices)
        // ====================================================================
        function initMagnetic() {
          if (reducedMotion) return;
          if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

          const targets = rootRef.current?.querySelectorAll<HTMLElement>('.mag');
          if (!targets) return;

          targets.forEach((btn) => {
            const onMove = (e: MouseEvent) => {
              const r = btn.getBoundingClientRect();
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              const offsetX = e.clientX - cx;
              const offsetY = e.clientY - cy;
              const dxNorm = r.width > 0 ? offsetX / (r.width / 2) : 0;

              gsap.to(btn, {
                x: offsetX * 0.35,
                y: offsetY * 0.35,
                rotation: dxNorm * 4,
                duration: 0.6,
                ease: 'power3.out',
                overwrite: 'auto',
              });
            };

            const onLeave = () => {
              gsap.to(btn, {
                x: 0,
                y: 0,
                rotation: 0,
                duration: 1.2,
                ease: 'elastic.out(1, 0.3)',
                overwrite: 'auto',
              });
            };

            btn.addEventListener('mousemove', onMove);
            btn.addEventListener('mouseleave', onLeave);
            cleanups.push(() => {
              btn.removeEventListener('mousemove', onMove);
              btn.removeEventListener('mouseleave', onLeave);
            });
          });
        }

        // Exact initialization sequence per spec
        initScrollVideo();
        initHeroMotion();
        initScenes();
        initWhy();
        initText();
        initMagnetic();

        ScrollTrigger.refresh();
      }, rootRef);

      cleanups.push(() => {
        gsapCtx.revert();
        for (const s of splitInstances) {
          try {
            s.revert();
          } catch {
            // ignore
          }
        }
        for (const io of flightObservers) {
          io.disconnect();
        }
        for (const h of slatHandles) {
          h.destroy();
        }
        resetSharedVideos();
      });

      setIsReady(true);
    }

    boot();

    return () => {
      cancelled = true;
      for (const fn of cleanups.reverse()) {
        fn();
      }
    };
  }, []);

  return (
    <div
      ref={rootRef}
      id="top"
      data-ready={isReady ? 'true' : 'false'}
      className="savarra-root"
    >
      <main>
        {/* ================================================================
            Section 1 — Hero (400vh desktop, 200vh mobile, sand #c09272)
           ================================================================ */}
        <section ref={heroAreaRef} className="hero-scroll-area" aria-label="SAVARRA Hero">
          {/* Intro background slat scene (z 0, desktop only) */}
          <div className="intro-bg" aria-hidden="true">
            <canvas
              ref={introBgCanvasRef}
              className="slat-fill"
              data-testid="intro-bg-canvas"
            />
          </div>

          {/* Sticky hero viewport (z 1) */}
          <div ref={heroWrapRef} className="hero-w">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={ASSETS.plateMobile}
              srcSet={`${ASSETS.plateMobile} 1400w, ${ASSETS.plateDesktop} 2048w`}
              sizes="100vw"
              alt="SAVARRA lodge courtyard at golden hour"
              referrerPolicy="no-referrer"
              className="hero-plate-img"
            />
            <canvas
              ref={heroVideoCanvasRef}
              className="hero-video"
              data-testid="hero-video-canvas"
            />

            <div ref={heroStageRef} className="hero-s">
              <header className="hero-nav">
                <nav className="hero-nav-left" aria-label="Primary">
                  <a href="#prologue" className="nav-link nav-menu mag">
                    <span className="nav-burger" aria-hidden="true" />
                    <span>MENU</span>
                  </a>
                  <a href="#prologue" className="nav-link nav-about">
                    ABOUT
                  </a>
                </nav>

                <a href="#top" className="nav-logo">
                  SAVARRA
                </a>

                <div className="hero-nav-right">
                  <span className="nav-lang">EN</span>
                  <a href="#prologue" className="nav-pill mag">
                    CONSULTATION
                  </a>
                </div>
              </header>

              <p className="hero-label lbl">INVESTMENT PROJECT</p>

              <a href="#prologue" className="hero-badge mag">
                <span>INVEST IN</span>
                <span>SAVARRA</span>
              </a>

              <div className="wordmark-w" aria-label="SAVARRA">
                <canvas
                  ref={wordmarkCanvasRef}
                  className="wordmark-canvas"
                  data-testid="wordmark-canvas"
                />
              </div>

              <div className="hero-info">
                <div className="hero-info-col">
                  <span className="hero-info-title">PRIVATE LODGE</span>
                  <span className="hero-info-sub">SOUTHERN PLAINS</span>
                </div>
                <div className="hero-info-col">
                  <span className="hero-info-title">LONG-TERM VALUE</span>
                  <span className="hero-info-sub">SUSTAINABLE STAYS</span>
                </div>
                <div className="hero-info-col">
                  <span className="hero-info-title">EXCLUSIVE ACCESS</span>
                  <span className="hero-info-sub">LIMITED OWNERSHIP</span>
                </div>
              </div>
            </div>
          </div>

          {/* Intro foreground slat scene (z 2) */}
          <div className="intro-over" aria-hidden="true">
            <canvas
              ref={introOverCanvasRef}
              className="slat-fill"
              data-testid="intro-over-canvas"
            />
          </div>
        </section>

        {/* ================================================================
            Section 2 — Prologue (118vh desktop, dark #120c07, z 3)
           ================================================================ */}
        <section
          ref={prologueSectionRef}
          id="prologue"
          className="prologue"
          aria-label="Prologue"
        >
          <div className="prologue-canvas-wrap" aria-hidden="true">
            <canvas
              ref={prologueCanvasRef}
              className="slat-fill"
              data-testid="prologue-canvas"
            />
          </div>

          <div className="prologue-quote-box">
            <blockquote className="prologue-quote">{PROLOGUE_QUOTE}</blockquote>
          </div>

          <div className="prologue-label-wrap">
            <span className="dotted-lbl">
              <span className="word-pop-target">PROLOGUE</span>
            </span>
          </div>
        </section>

        {/* Slat Band Transition Strip */}
        <div className="band-strip" aria-hidden="true">
          <canvas
            ref={bandCanvasRef}
            className="slat-fill"
            data-testid="band-canvas"
          />
        </div>

        {/* ================================================================
            Section 3 — Why Savarra Captivates (300vh desktop, stage #edd9cf)
           ================================================================ */}
        <section
          ref={whySectionRef}
          id="why"
          className="why"
          aria-label="Why Savarra captivates"
        >
          <div className="why-sticky">
            <div className="why-slat-wrap" aria-hidden="true">
              <canvas
                ref={whyCanvasRef}
                className="slat-fill"
                data-testid="why-canvas"
              />
            </div>

            <div className="why-frame">
              <div ref={whyTitleBlockRef} className="why-title-block">
                <span className="dotted-lbl why-label">
                  <span className="word-pop-target">UNIQUENESS</span>
                </span>
                <h2 className="why-heading">
                  <span>WHY SAVARRA</span>
                  <span className="why-heading-line2">CAPTIVATES</span>
                </h2>
              </div>

              <div className="why-cards">
                <a
                  ref={card1Ref}
                  href="#prologue"
                  className="why-card c1"
                  aria-label="Canvas suite"
                >
                  <span className="why-card-btn" aria-hidden="true" />
                </a>
                <a
                  ref={card2Ref}
                  href="#prologue"
                  className="why-card c2"
                  aria-label="Open-air bath"
                >
                  <span className="why-card-btn" aria-hidden="true" />
                </a>
                <a
                  ref={card3Ref}
                  href="#prologue"
                  className="why-card c3"
                  aria-label="Fire lounge"
                >
                  <span className="why-card-btn" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Fixed Sound Equaliser Toggle */}
      <button
        type="button"
        className={`sound-btn${soundOff ? ' off' : ''}${soundOnLight ? ' on-light' : ''}`}
        aria-label={soundOff ? 'Unmute ambient sound' : 'Mute ambient sound'}
        aria-pressed={soundOff}
        onClick={() => setSoundOff((prev) => !prev)}
      >
        <span className="sound-bars" aria-hidden="true">
          <span className="sound-bar" />
          <span className="sound-bar" />
          <span className="sound-bar" />
          <span className="sound-bar" />
          <span className="sound-bar" />
        </span>
      </button>
    </div>
  );
}
