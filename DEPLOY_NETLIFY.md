# Deploying ReflexBench to Netlify (Lovable-free)

This guide removes the Lovable-specific build tooling and ships the app to
Netlify as a standard TanStack Start + Vite project backed by your own
Supabase project. Follow every step in order.

---

## 0. Prerequisites

- Node 20+ and `bun` (or `npm`/`pnpm`) locally
- A GitHub repo containing this project (Lovable → GitHub sync, or manual push)
- A Netlify account
- A Supabase project you own (URL, publishable/anon key, service-role key)

---

## 1. Export the code out of Lovable

1. In Lovable: **GitHub → Connect project** and push to a repo you own, or
   download the codebase ZIP from the code panel.
2. Clone locally and confirm `bun install && bun run build` works before
   changing anything.

---

## 2. Remove Lovable-only build dependencies

The template uses `@lovable.dev/vite-tanstack-config`, which bundles the
TanStack Start plugin, React plugin, Tailwind v4 plugin, tsconfig-paths,
Nitro, env injection, dev-only tagger, and error reporters. Once off
Lovable, wire those up yourself.

### 2a. Uninstall Lovable packages

```bash
bun remove @lovable.dev/vite-tanstack-config @lovable.dev/cloud-auth-js nitro
```

Also delete `bunfig.toml` (its `minimumReleaseAgeExcludes` references
Lovable packages) or remove the Lovable entries from it.

### 2b. Install replacements

```bash
bun add -d @tanstack/router-plugin @netlify/vite-plugin-tanstack-start
```

(`@tailwindcss/vite`, `@vitejs/plugin-react`, `vite-tsconfig-paths`,
`@tanstack/react-start`, and `@tanstack/react-router` are already in
`package.json` — keep them.)

### 2c. Rewrite `vite.config.ts`

Replace the file with a plain Vite config:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tsConfigPaths from "vite-tsconfig-paths";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { tanStackRouter } from "@tanstack/router-plugin/vite";
import netlify from "@netlify/vite-plugin-tanstack-start";

export default defineConfig({
  plugins: [
    tsConfigPaths(),
    tailwindcss(),
    tanStackRouter({ target: "react", autoCodeSplitting: true }),
    tanstackStart(),
    react(),
    netlify(),
  ],
  server: { port: 8080 },
});
```

The Netlify plugin swaps the Cloudflare Worker target for a Netlify
Functions target automatically — no `nitro`/`server.ts` wrapper needed.

### 2d. Simplify the SSR entry

Open `src/server.ts` and replace the whole file with:

```ts
export { default } from "@tanstack/react-start/server-entry";
```

The custom `renderErrorPage` / h3-swallow workaround was Lovable-specific.
Delete `src/lib/error-page.ts`, `src/lib/error-capture.ts`, and the
`import "./lib/error-capture"` side-effect if nothing else imports them.
`src/start.ts` can drop `errorMiddleware` too — TanStack's default error
component handles SSR failures.

### 2e. Remove other Lovable glue

- Delete `src/lib/lovable-error-reporting.ts` and any imports of it
  (search `reportLovableError`, `@lovable.dev/*`).
- Delete `src/integrations/lovable/`.
- Google OAuth: replace `lovable.auth.signInWithOAuth(...)` calls with
  `supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin }})`.
  Configure the Google provider in your Supabase dashboard (Authentication → Providers).
- Remove `.lovable/` folder and `AGENTS.md` if you don't want them shipped.

---

## 3. Environment variables

The Lovable-managed `.env` is auto-generated. Replace it with your own
values on Netlify (**Site settings → Environment variables**):

| Name | Where it's used | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | client bundle | Public. |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | client bundle | Publishable/anon key. Public. |
| `VITE_SUPABASE_PROJECT_ID` | client bundle | Public. |
| `SUPABASE_URL` | server functions | Same value as above; server needs its own copy. |
| `SUPABASE_PUBLISHABLE_KEY` | server functions | Publishable/anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | server functions | **Secret.** Never expose. |

Set all six. Locally, put them in `.env` (already gitignored).

---

## 4. Provision your Supabase backend

Lovable Cloud managed migrations for you. On your own project you run them
manually:

1. Create a new Supabase project.
2. Install the Supabase CLI: `bun add -d supabase` (or `npm i -g supabase`).
3. Link and push:
   ```bash
   supabase link --project-ref <your-ref>
   supabase db push
   ```
   This applies every SQL file in `supabase/migrations/` (tables, RLS,
   GRANTs, rate-limit triggers, `anon_rate_limits`, `has_role`, etc.).
4. In the Supabase dashboard, enable the auth providers you use
   (Email + Google) and set the site URL to your Netlify domain.
5. Insert your own UUID into `public.admin_users` (via SQL editor) if you
   want the `/admin/feedback` route to work, and mirror that UUID in
   `src/lib/admin.ts`.

---

## 5. Netlify configuration

Create `netlify.toml` at the repo root:

```toml
[build]
  command = "bun run build"
  publish = "dist"

[build.environment]
  NODE_VERSION = "20"
```

The `@netlify/vite-plugin-tanstack-start` plugin emits the `dist/`
output and the serverless function bundle automatically — no
`functions` directory or `_redirects` file needed. Deep-link refreshes
work out of the box.

If you prefer npm/pnpm, change the command to `npm run build` /
`pnpm build` and drop a matching lockfile.

---

## 6. Deploy

1. Push to GitHub.
2. Netlify → **Add new site → Import from Git** → pick the repo.
3. Framework: **Vite**. Build command and publish dir come from
   `netlify.toml`.
4. Paste the six env vars from step 3.
5. Deploy. First build takes ~2 min.
6. In Supabase → Authentication → URL configuration, add the Netlify
   URL (both `https://<site>.netlify.app` and any custom domain) to
   **Site URL** and **Redirect URLs**.

---

## 7. Post-deploy verification checklist

- [ ] Home page renders and has real `<title>` / meta tags
- [ ] Sign up + sign in (email) works
- [ ] Google sign-in works and returns to the site
- [ ] Playing a test saves a score (check `public.scores` in Supabase)
- [ ] Anonymous feedback submit is rate-limited after a rapid second click
- [ ] `/admin/feedback` loads for your admin UUID and 404s for others
- [ ] Refreshing `/tests/reaction-time` directly returns 200, not 404

---

## 8. What you can safely delete after cutover

- `bunfig.toml` (Lovable release-age guard)
- `.lovable/`
- `AGENTS.md`
- `src/integrations/lovable/`
- `src/lib/lovable-error-reporting.ts`
- `src/lib/error-page.ts`, `src/lib/error-capture.ts` (if unused after step 2d)
- Any `@lovable.dev/*` references in code or comments

Anything under `src/integrations/supabase/` is standard Supabase glue —
keep it. `supabase/migrations/` is your source of truth for the schema —
keep it and commit new migrations going forward.

---

## 9. Ongoing dev

```bash
bun install
bun run dev       # local dev on :8080
bun run build     # production build (what Netlify runs)
bun run test      # vitest
bun run lint
```

Ship new migrations with `supabase migration new <name>` and
`supabase db push`. That's it — no Lovable dependency in the loop.
