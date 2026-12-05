# Setup & Recovery Guide

## Prerequisites
- **Node.js** 20+ (tested on Node v26.13.0)
- **npm** 10+

## Installation
```bash
git clone https://github.com/rashedislamrion/savarra.git
cd savarra
npm ci
```
*(Use `npm install` if `package-lock.json` is unavailable or needs regeneration.)*

## Environment Variables
Copy `.env.example` to `.env.local` if you need to configure environment variables (such as `GEMINI_API_KEY` if using server-side Gemini features). Never commit `.env.local` or any real API keys.

## Running Locally
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

## Validation & Build
```bash
npm run lint        # ESLint
npx tsc --noEmit    # TypeScript type-checking
npm run build       # Next.js production build
```
