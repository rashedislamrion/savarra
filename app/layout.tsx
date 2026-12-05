import type { Metadata } from 'next';
import Script from 'next/script';
import './globals.css';

export const metadata: Metadata = {
  title: 'SAVARRA — Safari Lodge Investment',
  description:
    'Private safari lodge investment in the Southern Plains. Long-term value, sustainable stays, and limited ownership.',
  openGraph: {
    title: 'SAVARRA — Safari Lodge Investment',
    description:
      'Private safari lodge investment in the Southern Plains. Long-term value, sustainable stays, and limited ownership.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'SAVARRA — Safari Lodge Investment',
    description:
      'Private safari lodge investment in the Southern Plains. Long-term value, sustainable stays, and limited ownership.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/npm/lenis@1.3.15/dist/lenis.css"
        />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Script
          src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js"
          strategy="beforeInteractive"
        />
        <Script
          src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/ScrollTrigger.min.js"
          strategy="beforeInteractive"
        />
        <Script
          src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/CustomEase.min.js"
          strategy="beforeInteractive"
        />
        <Script
          src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/SplitText.min.js"
          strategy="beforeInteractive"
        />
        <Script
          src="https://cdn.jsdelivr.net/npm/lenis@1.3.15/dist/lenis.min.js"
          strategy="beforeInteractive"
        />
      </body>
    </html>
  );
}
