# 10x Astro Starter

![](./public/template.png)

A modern, opinionated starter template for building fast, accessible web applications.

## Tech Stack

- [Astro](https://astro.build/) v7 - Modern web framework with server-first rendering
- [React](https://react.dev/) v19 - UI library for interactive components
- [TypeScript](https://www.typescriptlang.org/) v6 - Type-safe JavaScript
- [Tailwind CSS](https://tailwindcss.com/) v4 - Utility-first CSS framework
- [Supabase](https://supabase.com/) - Authentication and backend-as-a-service
- [Cloudflare Workers](https://workers.cloudflare.com/) - Edge deployment runtime

## Prerequisites

- Node.js v26.13.0 (as specified in `.nvmrc`)
- npm (comes with Node.js)

## Getting Started

1. Clone the repository:

```bash
git clone https://github.com/przeprogramowani/10x-astro-starter.git
cd 10x-astro-starter
```

2. Install dependencies:

```bash
npm install
```

3. Set up Supabase and configure environment variables — see [Supabase Configuration](#supabase-configuration) below.

4. Create a `.dev.vars` file for local Cloudflare dev secrets:

```bash
cp .env.example .dev.vars
```

5. Run the development server:

```bash
npm run dev
```

## Available Scripts

- `npm run dev` - Start development server (Cloudflare workerd runtime)
- `npm run build` - Build for production
- `npm run preview` - Preview production build
- `npm run lint` - Run ESLint with type-checked rules
- `npm run lint:fix` - Auto-fix ESLint issues
- `npm run format` - Run Prettier
- `npm run smoke` - Smoke test the auth flow against a running server (`BASE_URL`, defaults to `http://localhost:4321`; write mode against a non-local host needs `SMOKE_ALLOW_WRITE=1`)
- `npm run test:scheduler` - Unit-test the SM-2 review scheduling rule (`src/lib/services/review-scheduler.ts`); no server or database needed
- `npm run test:integration` - Run the Vitest integration suite (`tests/integration/`) against a running local stack; see [Integration tests](#integration-tests)

## Project Structure

```md
.
├── src/
│ ├── layouts/ # Astro layouts
│ ├── pages/ # Astro pages
│ │ └── api/ # API endpoints
│ ├── components/ # UI components (Astro & React)
│ └── assets/ # Static assets
├── public/ # Public assets
├── wrangler.jsonc # Cloudflare Workers config
```

## Supabase Configuration

This project uses [Supabase](https://supabase.com/) for authentication. Environment variables are declared via Astro's `astro:env` schema and are treated as **server-only secrets** — they are never exposed to the client.

### First-time setup (local, no cloud project needed)

Requires [Docker](https://www.docker.com/) and ~7 GB RAM.

1. Create your `.env` file:

```bash
cp .env.example .env
```

2. Initialize the local Supabase project (creates a `supabase/` config folder):

```bash
npx supabase init
```

3. Start the local stack (downloads Docker images on first run):

```bash
npx supabase start
```

4. Copy the credentials printed by the CLI into your `.env` and `.dev.vars`:

```
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_KEY=<anon key from CLI output>
```

5. To stop the stack when done:

```bash
npx supabase stop
```

The local Studio UI is available at `http://localhost:54323`.

Besides Supabase Auth's `auth.users`, the app uses the `public.flashcards` table; its schema and row-level security policies live in `supabase/migrations/` and are applied automatically by `npx supabase start` (or `npx supabase db reset`).

### Using a cloud Supabase project instead

If you prefer to use a hosted Supabase project, add these variables to your `.env` and `.dev.vars` files:

| Variable       | Description                                                |
| -------------- | ---------------------------------------------------------- |
| `SUPABASE_URL` | Project URL from Supabase dashboard → Settings → API       |
| `SUPABASE_KEY` | `anon` public key from Supabase dashboard → Settings → API |

```
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_KEY=<anon-key>
```

### Email confirmation in local development

By default Supabase requires email confirmation before a user can sign in. To skip this during local development:

1. Open the Supabase dashboard for your project
2. Go to **Authentication → Email → Confirm email**
3. Toggle it **off**

Users can then sign in immediately after sign-up without clicking a confirmation link.

### Auth routes

| Route                 | Description                                                             |
| --------------------- | ----------------------------------------------------------------------- |
| `/auth/signin`        | Email/password sign-in form                                             |
| `/auth/signup`        | Email/password sign-up form                                             |
| `/auth/confirm-email` | Post-signup "check your inbox" page                                     |
| `/dashboard`          | Example protected page (redirects to `/auth/signin` if unauthenticated) |

Route protection is handled in `src/middleware.ts`. Add paths to the `PROTECTED_ROUTES` array there to require authentication.

## Deployment

This project deploys to [Cloudflare Workers](https://workers.cloudflare.com/).

1. Build the project:

```bash
npm run build
```

2. Deploy with Wrangler:

```bash
npx wrangler deploy
```

Set `SUPABASE_URL` and `SUPABASE_KEY` as secrets in your Cloudflare dashboard or via `npx wrangler secret put`.

## Smoke test

`scripts/smoke.mjs` is a dependency-free Node script that walks the whole auth flow (sign-up, sign-in, protected page, sign-out) over HTTP. Run it against the dev server or the production preview after dependency upgrades:

```bash
npm run dev            # or: npm run build && npm run preview
BASE_URL=http://localhost:4321 npm run smoke
```

It needs a reachable Supabase instance (local or cloud) with email confirmation disabled. In the default (write) mode it creates accounts, so it refuses to run when `BASE_URL` is not localhost unless `SMOKE_ALLOW_WRITE=1` is set; `SMOKE_READONLY=1` is always allowed.

> **Note:** this script exists primarily to guard the development of the starter itself — it is a fast sanity check that dependency upgrades did not break the build, the Cloudflare adapter or the Supabase auth flow. It is **not** a substitute for a real test suite. Once you build your own product on top of this starter, add proper tests (unit, integration, end-to-end) suited to your application.

## Integration tests

`tests/integration/` holds a [Vitest](https://vitest.dev/) suite that checks, over HTTP and the Supabase Data API, that one account cannot read or change another account's flashcards and that anonymous clients reach no protected page or endpoint. It replaces the former `scripts/test-rls.mjs`, which no longer exists.

Prerequisites:

1. Local Supabase running (`npx supabase start`) with email confirmation off (the default in `supabase/config.toml`).
2. The app server running against that Supabase (`npm run dev`, or `npm run build && npm run preview`).
3. `SUPABASE_URL` and `SUPABASE_KEY` for the local stack, read from the shell environment first and from `.dev.vars` second.

```bash
BASE_URL=http://localhost:4321 npm run test:integration
```

`BASE_URL` defaults to `http://localhost:4321` and must be an absolute URL. The suite creates throwaway accounts and cards, so it has a local-only guard: it refuses to run unless both `SUPABASE_URL` and `BASE_URL` point at `localhost`, `127.0.0.1` or `[::1]`. If Supabase or the server is unreachable, it fails fast with a message naming the missing piece.

> **Note:** the app server reads `.dev.vars` in preference to the process environment, and your `.dev.vars` may point at a hosted project. To run the suite against the local stack, point `.dev.vars` at local Supabase, or keep a separate `.dev.vars.local` with local values and start the server with `CLOUDFLARE_ENV=local`, then export `SUPABASE_URL` and `SUPABASE_KEY` (local values) in the shell that runs the tests so they do not fall back to a hosted `.dev.vars`.

## CI

GitHub Actions runs three jobs on every push and PR to `main`:

- **code-reviewer** — typecheck and tests of `packages/code-reviewer`. No secrets required.
- **ci** — lint, `astro check` and build. Configure `SUPABASE_URL` and `SUPABASE_KEY` as repository secrets for the build step.
- **smoke** — starts a local Supabase via the Supabase CLI, builds, serves the production preview on the Cloudflare runtime and runs `npm run smoke` and `npm run test:integration` against it. No secrets required.

## AI code review

`.github/workflows/review.yml` reviews every pull request to `main` with `packages/code-reviewer`. The reviewer's code is taken from the base branch; the pull request's commits are only read as a diff (without `package-lock.json`, unless nothing else changed).

Each run posts a comment with the verdict, six scores and a summary, sets the `ai-cr:passed` or `ai-cr:failed` label and reports the `ai-cr` commit status:

| Status    | Meaning                                                                  |
| --------- | ------------------------------------------------------------------------ |
| `pending` | Review in progress, or the run was cancelled                             |
| `success` | Verdict `pass`                                                           |
| `failure` | Verdict `fail`                                                           |
| `error`   | No verdict (missing key, API error, diff over the limit); labels removed |

Add the `ai-cr:review` label to run the review again, for example after editing only the title or description.

What a maintainer has to set up:

- the `OPENROUTER_API_KEY` repository secret (use a key with a credit limit);
- branch protection on `main` requiring the `ai-cr` status with GitHub Actions as its expected source (otherwise anyone with write access can post `success` through the API), after the first successful run and without enforcing it for administrators.

Exceptions, merged by an administrator:

- pull requests from forks and from Dependabot are not reviewed and get no `ai-cr` status;
- diffs over 200,000 characters are rejected. Skill syncs (`.claude/`) go in a separate pull request, which may exceed the limit.

The pull request that introduces the reviewer cannot review itself, because the base branch has no action yet. The gate does not protect against someone with write access who edits `review.yml` in their own pull request.

Cost: about 0.14 USD per attempt for the largest diff on the default model (an estimate); retries and re-runs add to it. Token usage is printed in the job log.

## Reviewer evals

Paid model calls, run locally; not part of CI. Run them before changing the review prompt or model. In `packages/code-reviewer`, with `OPENROUTER_API_KEY` in `.env`:

| Command                 | What it does                                                                            |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `npm run eval`          | All cases on all models; add `-- --filter-providers produkcja` for the production model |
| `npm run eval:validate` | Checks the config, no model calls                                                       |
| `npm run eval:view`     | Opens the report of past runs                                                           |

Go through these scripts, not `npx promptfoo` directly: `evals/run.ts` sets flags without which diffs containing `{{ }}` fail. A full run cost about 0.10 USD in reviews, plus the judge. Exit code 100 means failed assertions or call errors.

The command passes `OPENROUTER_API_KEY` from `.env` to `npx promptfoo`. Only promptfoo's own version is pinned, not its dependencies, so use a separate key with a low credit limit for evals, not the one in the repository secret.

## License

MIT
