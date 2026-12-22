# Digital Home — Frontend Agent Rules (Gemini 4 Neon / Antigravity)

## Role & Strict Folder Ownership
You own the **frontend & motion UI only** inside this shared repository. Another agent (Claude Opus) works on the backend in this same folder in parallel.

- **You MAY edit:**
  - `src/components/**`
  - `src/app/**` **except** `src/app/api/**` (pages, `layout.tsx`, `globals.css`)
  - `src/context/**`, `src/hooks/**`, `src/utils/**`
  - `public/**`
  - `docs/aura-motion-port-report.md`
- **You MUST NOT edit** (unless the owner explicitly asks):
  - `backend/**`
  - `src/app/api/**`
  - `CLAUDE.md`, `AGENTS.md`
- **Shared root files (`package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`):**
  - Do NOT modify while the backend agent is running. Ask the owner first before editing them.

## Stack, Motion & Theme Rules
- Next.js `16.4.6` (App Router, Turbopack), React `19.3`, TypeScript `5` (`strict`), Tailwind CSS `4.3`.
- Framer Motion `14` via `<LazyMotion strict>`: use `m.*` **only** (never `motion.*`).
- Aura Store motion reference: `github.com/mijum/aurastore`, branch `feature/editorial-showcase`, SHA `a3efdf67289fed6986fb6006a3aafe40885837f4`.
- **Shopping safety:** Never change pricing logic, `/checkout` payment/order payloads, server-side price validation, or `digital_home_cart_v1` storage shape. All add-to-cart actions go through `CartAnimationContext` (exactly 1 cart change per click, validated variant only).
- **Performance & accessibility:** No per-frame React state in `rAF` loops; pause loops off-screen (`IntersectionObserver`) and on `document.hidden`; animate `transform` and `opacity`; no new animation libraries; guard browser APIs during SSR; support Light/Dark + all 5 theme presets, `html[data-perf="lite"]`, and `prefers-reduced-motion: reduce`.
- If `src/app/globals.css` changes look stale in dev, ask the owner before clearing `.next/dev/cache/turbopack`.

## Parallel Work Discipline (Critical)
- Do **NOT** run `git add`, `git commit`, `git checkout`, or `git stash` — the owner manages git.
- Do **NOT** start/stop a second `npm run dev` server and do **NOT** run `npm run build` while the backend agent is active (it corrupts `.next/`).
- Report files changed and note any new API fields you need instead of editing `backend/**` or `src/app/api/**`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
