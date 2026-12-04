# EduVibe — PW Gateway & Learning Portal (Clone)

A faithful, deployable clone of the **Physics Wallah — EduVibe** site
(`pw.eduvibe.cc.cd`): the split-screen landing/login experience, "Guest Access
(Bypass)" flow, and a full batches → subjects → lectures → video-player dashboard.

Built with **Vite + React + TypeScript**. Deploys to **Vercel** with zero config.

## What's included

- **Landing / Login** (`/`) — branded marketing panel + "Continue with Google"
  and "Guest Access (Bypass)" card, matching the original copy.
- **Batches dashboard** (`/batches`) — a **19,000-entry scalable catalog** with
  free-text search, exam tabs (JEE / NEET / Foundation / Board / SSC / CUET) and
  pagination (24 per page + jump-to-page).
- **Batch detail** (`/batch/:id`) — subjects, chapters and lecture lists
  (generated on demand from the batch id).
- **Watch / player** (`/watch/:batchId/:lectureId`) — lecture playlist + player shell.
- **Mirrors the original's URLs** — `/study?batchId=…` redirects to the batch page, and
  `/study/topic?batchId=…&subjectId=…&name=…` renders that subject's chapters/lectures.
  Any id resolves to deterministic **sample** content (no copyrighted PW data).
- **Auth** — client-side session (localStorage). Google sign-in is mocked; swap
  in a real provider (Firebase / Auth0 / NextAuth) when wiring it up.

> ⚠️ **Content notice.** All **19,000 batches** in this clone are **generated,
> placeholder / sample data** (see `src/data/catalog.ts`). The original site
> aggregates Physics Wallah's paid material; this clone does **not** include or
> link to any copyrighted videos, notes, or DPPs. Populate the catalog with
> content you have the rights to distribute.

## Using your own batch data

The catalog is produced by `makeCatalog()` in `src/data/catalog.ts`. To use real
data you have the rights to:

1. Replace `makeCatalog(TOTAL)` with your own loader, e.g. fetch from an API or
   import a JSON/CSV. Items just need to match the `BatchCard` shape
   (`id, title, tag, exam, subtitle, students, rating, gradient`).
2. For the detail/watch pages, `getBatch(id)` expands a card into a full `Batch`
   (subjects → chapters → lectures). Point it at your own detail source instead
   of the built-in generator.
3. Keep the id stable and unique — it's used in the `/batch/:id` and
   `/watch/:batchId/:lectureId` URLs.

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
  data/catalog.ts     # ★ 19k sample batch generator + search/getBatch
  components/         # Logo, StarRating, Navbar, Icons
  pages/              # Landing, Batches, BatchDetail, Watch, NotFound
public/favicon.svg
server.mjs           # zero-dep static server (preview / npm run serve)
```
