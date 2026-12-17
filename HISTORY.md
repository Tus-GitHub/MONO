# AMOR — Project History & Invariants

> **Quick-read context** for every new chat and feature. For deep historical logs, see `memory.md`.

## Core Invariants (Do Not Break)
- **App Name & Brand:** User-facing name is **AMOR** (`AmorMark`, `https://amor-together.vercel.app`). Repo/env prefixes (`MONO_*`) remain where already in code.
- **Stack:** Next.js 16 (App Router, `next build --webpack`, `src/proxy.ts`), React 19, TypeScript (strict), Tailwind v4 (`src/app/globals.css` tokens), PostgreSQL + Prisma 6.19.3, Vitest.
- **Couple Scoping & Auth:** Every protected route/action must validate the DB-backed `AuthSession` and active `coupleId` (or approved read-only `history-access`). Never trust client-supplied IDs.
- **E2EE Chat:** AES-256-GCM in browser; recovery code never leaves the client. Dual-email OTP approval required for permanent Chat reset.
- **PWA & Responsive:** Support `320px`, `390px`, `768px`, `1024px+`, and mobile landscape; respect `--kb`, `--vvh`, `--safe-*` tokens; never cache `/api/**` or `/media/**` in `public/sw.js`.
- **Security Headers:** `next.config.ts` enforces CSP, `X-Frame-Options: DENY`, `nosniff`, `poweredByHeader: false`, `productionBrowserSourceMaps: false`.

## Recent Milestones
- **2026-12-17 (local, unpublished):** Full audit (speed, security, codebase). 294 integration + 694 unit tests, tsc, build green. Fixed `src/lib/privacy/migration.ts` `tables` map (added `AudioUpload`, `ChatVideo`, `GameChatSignal`) and removed dead code. Details in `memory.md`.
- **2026-12-15 (published):** Merged `feat/allow-local-database` (`d9600cc`, `ALLOW_LOCAL_DATABASE` for the self-hosted server) and made the flag ignored on Vercel (`env.test.ts`). Added scroll reveals, count-up stats and a favourite heart burst (`src/components/motion/`) on built-in browser APIs, no library (Motion was tried and removed for size); about 1–2 KB gz in total.
- **2026-11-19 (`da17433`):** Hardened `next.config.ts` (`poweredByHeader: false`, `productionBrowserSourceMaps: false`); audited dependencies.
- **2026-11-18 (`57d7ceb`):** Added `loading.tsx` skeletons for `/games`, `/settings`, and `/chat`.
- **2026-11-18 (`3d780a7`):** Added `loading.tsx` skeletons and `prefetch` to `/memories` and `/dates` navigation tabs for instant tab switching.
- **2026-11-18 (`eb0ddad`):** Major UI & flow polish: landing hero preview, gradient couple home header, tinted stat tiles, editorial memory quotes, `PendingReviewBanner` (`/dates/history?filter=to-review`), `StickyBar` desktop gutters, `DatesNav` 44px touch targets, `MonthCalendar` responsive sizing, `TabsList` `ResizeObserver`, and PWA `shortcuts` + explicit `icons` metadata.
- **2026-11-17 (`0a2ccea` / `b14b15c`):** AMOR rebrand, saved solo game scores, dual-email OTP Chat reset with permanent deletion, and archived-space read-only access.
