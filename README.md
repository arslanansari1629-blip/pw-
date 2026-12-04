# EduVibe — PW Gateway & Learning Portal (Clone)

A faithful, deployable clone of the **Physics Wallah — EduVibe** site
(`pw.eduvibe.cc.cd`): the split-screen landing/login experience, "Guest Access
(Bypass)" flow, and a full batches → subjects → lectures → video-player dashboard.

Built with **Vite + React + TypeScript**. Deploys to **Vercel** with zero config.

## What's included

- **Landing / Login** (`/`) — branded marketing panel + "Continue with Google"
  and "Guest Access (Bypass)" card, matching the original copy.
- **Batches dashboard** (`/batches`) — searchable, filterable grid of batches
  (JEE / NEET / Foundation / Board).
- **Batch detail** (`/batch/:id`) — subjects, chapters and lecture lists.
- **Watch / player** (`/watch/:batchId/:lectureId`) — lecture playlist + player shell.
- **Auth** — client-side session (localStorage). Google sign-in is mocked; swap
  in a real provider (Firebase / Auth0 / NextAuth) when wiring it up.

> ⚠️ **Content notice.** All batches, subjects and lectures in `src/data/batches.ts`
> are **placeholder / sample data** for the UI. The original site aggregates
> Physics Wallah's paid material; this clone does **not** include or link to any
> copyrighted videos, notes, or DPPs. Populate `src/data/batches.ts` (or your own
> API) with content you have the rights to distribute.

## Local development

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build -> dist/
npm run preview  # preview the build
```

## Deploy to Vercel

1. Push this repo to GitHub.
2. In Vercel, **Import** the repository (Vercel auto-detects Vite).
3. Build command: `npm run build` · Output directory: `dist` (pre-filled).
4. A `vercel.json` is included so client-side routes (`/batches`, `/batch/:id`,
   `/watch/...`) fall back to `index.html`.

## Project structure

```
src/
  main.tsx            # entry
  App.tsx             # routes + auth guard
  index.css           # design system
  lib/auth.tsx        # mock auth context
  data/batches.ts     # ★ sample batch/lecture data
  components/         # Logo, StarRating, Navbar, Icons
  pages/              # Landing, Batches, BatchDetail, Watch, NotFound
public/favicon.svg
```
