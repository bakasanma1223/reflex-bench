# ReflexBench

A collection of short cognitive mini-games measuring reaction time, memory, attention, and precision.

## What it does

Fifteen browser-based tests — reaction time, sequence memory, aim trainer, number memory, verbal memory, chimp test, visual memory, typing test, click speed, Stroop test, go/no-go, N-back, math reflex, flanker test, and audio reaction time. Each takes under two minutes. Scores are saved to a leaderboard; signed-in users get a cognitive profile across four categories (Speed, Memory, Attention, Precision) and a daily challenge streak.

## Why it exists

Inspired by Human Benchmark — but with more tests, instant feedback during play, no account required to try, per-test run history with JSON/CSV export, and a cognitive profile that aggregates results across categories instead of showing isolated scores.

## Tech stack

- **Framework:** TanStack Start (React 19, SSR, file-based routing)
- **Build:** Vite 8, TypeScript (strict)
- **UI:** Tailwind CSS v4, Radix primitives (shadcn/ui), Framer Motion, 6 color themes
- **Backend:** Supabase (PostgreSQL, auth, RLS, rate limiting)
- **Testing:** Vitest
- **Deployment:** Netlify (via `@netlify/vite-plugin-tanstack-start`)
- **Package manager:** npm

## Setup

Prerequisites: Node 20+, npm, a Supabase project.

```bash
git clone <repo-url>
cd reflexbench
npm install

# Copy the environment template and fill in your Supabase values
cp .env.example .env

# Push migrations to your Supabase project (requires Supabase CLI)
supabase link --project-ref <your-project-ref>
supabase db push

# Start dev server
npm run dev
```

The dev server runs on `http://localhost:8080`.

### Environment variables

| Variable | Required | Notes |
|----------|----------|-------|
| `VITE_SUPABASE_URL` | Yes | Your Supabase project URL (public, inlined in client bundle) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Yes | Your Supabase anon/publishable key (public) |
| `SUPABASE_URL` | Yes | Same as above — server-side mirror |
| `SUPABASE_PUBLISHABLE_KEY` | Yes | Same as above — server-side mirror |
| `SUPABASE_SERVICE_ROLE_KEY` | For admin features | Server-only — never expose |

### Available scripts

- `npm run dev` — start dev server
- `npm run build` — production build
- `npm run preview` — preview production build
- `npm run test` — run vitest
- `npm run lint` — ESLint check
- `npm run format` — Prettier format

## Current status

**Working.** The app is fully playable with all 15 tests, leaderboards, auth, daily challenges, cognitive profiles, and an admin feedback dashboard. It has been deployed to Netlify. See `DEPLOY_NETLIFY.md` for deployment instructions.

## Known limitations

- The admin dashboard requires manually adding user UUIDs to `src/lib/admin.ts` — there is no self-service admin grant flow.
- Anonymous scores are stored in localStorage only; signing in after a test does not retroactively save that score.
- Supabase service role key must be set on the server (not possible with client-only hosting).
- The soft anti-cheat (`score-plausibility.ts`) is defense-in-depth, not authoritative — a determined attacker can forge events.

## License

MIT
