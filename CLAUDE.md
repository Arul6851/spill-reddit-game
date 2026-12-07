# Spill

A daily Reddit game on Devvit Web, built for Reddit's Game of the Day hackathon. The cat knocks a cup over, the player drops four napkins, and the coffee spreads for six steps.

The full spec is imported here and is the source of truth: @SPILL_BRIEF.md

## Where we are

Update this section whenever a gate passes. A new session starts from here.

- Current step: M1 work is done (all section 4 tests pass). The M0 gate is still open: the app is not registered, so nothing has run inside Reddit yet.
- Last gate passed: none
- Notes for the next session:
  - The template (reddit/devvit-template-react at a080d86, devvit 0.15.4) is in place and its dependencies are installed. Type check, lint, tests and build all pass on Node 26.14.0.
  - The app is not registered yet. `devvit.json` and `package.json` still say `<% name %>` on purpose: `npx devvit init` fills them in. Do not edit them by hand. Init needs the owner once in a browser (developers.reddit.com/new); the code it returns also logs the CLI in.
  - `devvit-mcp` is connected, but its `devvit_search` tool fails on Node 26: its `better-sqlite3` has no build for Node 26 and there is no C++ compiler here. It would need Node 24 (the template's `.nvmrc`). Until then, docs come from https://developers.reddit.com/docs/llms.txt and the installed packages.
  - M1 changed two template tsconfigs, both needed: `tools/tsconfig.shared.json` turns off `noUncheckedIndexedAccess` (engine.ts has 19 index-access errors under it; editing the engine was not allowed), adds Node types and `rewriteRelativeImportExtensions` (for the test's `./engine.ts` import). `tools/tsconfig.server.json` includes `*.json` so `desks.json` can be imported.
  - `tsc --build` skips files moved in with an old timestamp. If a moved file seems unchecked, touch it.
  - The template's `AGENTS.md` and `README.md` are stale (they name tRPC and scripts that do not exist). Trust `package.json` and the code.
  - Checked in the installed packages: `redis.set(key, value, { nx: true })` exists, so does `hSetNX`. There is no `zCount` or `zRevRank`. Redis and the Reddit API are enabled automatically when `devvit.json` has a `post` block, so no `permissions` entry is needed for them.
  - `devvit upload` installs on the subreddit only the first time. After every later upload run `npx devvit install <subreddit>`, or the subreddit keeps running the last playtest build and the old cron.
  - Open questions for the owner are listed in the M0 report: Share authorship on an unpublished app, the feed card size budget, Journeys, and whether other accounts can open an unpublished app's posts.

## Deadline

- Final upload: Wednesday 9 December 2026, 02:00 IST. Submissions close at 07:30 IST.
- Nothing can be changed during judging (9 to 16 December). Daily posts, scoring and the sign must run unattended.
- When time is short, cut in this order: desk editor, flair and Journeys, cat tricks, 3D view. Never cut the 2D game, the result card or the daily job.

## Hard rules

1. Never publish the app. Upload privately only. Never run any script that publishes or launches it publicly. Its name is listed under Commands.
2. No outside services: no external fetch, no AI or LLM calls at run time, no CDNs, no analytics.
3. `src/shared/engine.ts` holds every game rule. Import it. Never re-implement it or change what it does. `engine.test.ts` must pass before every upload.
4. `desks.json` is server-only. Client code never imports it. Never send `bestLayout` to a player who has no scored attempt on that desk.
5. The server trusts nothing from the client. Identity comes from the Devvit context. Validate with `isValidLayout`, then score with `simulate` on the server.
6. One scored attempt per player per desk, written once.
7. Original art only. No emoji, no icon fonts, no brand logos, no third-party images. Fonts are bundled locally with their licence.
8. Never guess a Devvit API. Check the template's code and the Devvit docs (the `devvit-mcp` server) first. If the docs disagree with the brief, follow the docs and tell me.

## How to work

- Build in the order of section 10 of the brief, one step at a time.
- Work in small slices. After each slice, run the type check and the tests, then stop and tell me exactly what to check on my phone.
- Do not start the next step until I say its gate passed.
- No new dependencies without asking. The only planned one is `three`, at step M5.
- No refactors, extra abstractions or features outside the brief. Section 11 of the brief lists what not to build.
- Use the UI copy in section 6 and the palette in section 9 exactly as written.
- Mobile first: portrait, 360 px wide and up, no scrolling in the game view, tap targets at least 44 px.
- If a step runs more than 30 minutes over its slot, stop and offer me a simpler option.
- Commit after every passed gate, with a message that names the step.

## Reporting

End every slice with four short lines: what changed, how to test it on a phone, anything that differs from the brief, and what comes next.

## Commands

Taken from `package.json`. Node 24 or newer is required (this machine has 26.14.0).

- First time only: `npx devvit init` (registers the app name in the browser and logs the CLI in)
- Playtest: `npm run dev` (runs `devvit playtest`: rebuilds and reinstalls on every save, streams logs)
- Type check: `npm run test:types` (runs `tsc --build`)
- Tests: `npm run test:unit` (Node's built-in test runner over `src/**/*.test.ts`)
- Lint: `npm run lint`
- Build: `npm run build` (runs `vite build` into `dist/`)
- Upload (private): `npm run test:unit`, then `npm run deploy` (type check, lint, then `devvit upload`, which is private by default), then `npx devvit install <subreddit>` so the subreddit runs the uploaded version
- Check what is installed: `npx devvit list installs <subreddit>`
- Logs: `npx devvit logs <subreddit>`
- Never run: `npm run launch` (it runs `devvit publish`). Never run `npx devvit publish` directly either.

## Project layout

From the template:

- `devvit.json`: app config. Entry points, menu items, forms and triggers are declared here and point at `/internal/...` routes. The scheduler and settings will be added here.
- `src/client/`: web view code, built by Vite. `splash.html` and `splash.tsx` are the feed card (the `default` entry point, shown inline in the feed). `game.html` and `game.tsx` are the game view (the `game` entry point, opened with `requestExpandedMode`). `index.css` loads Tailwind.
- `src/server/`: Hono server, bundled to `dist/server/index.cjs`. `index.ts` mounts `/api` (the only routes the client can call, in `routes/api.ts`) and `/internal` (called by Reddit only: `routes/menu.ts`, `routes/forms.ts`, `routes/triggers.ts`). `core/post.ts` creates posts. Server-only: nothing here is importable from the client.
- `src/shared/`: code and types used by both sides.
- `public/`: static files copied into the client build.
- `tools/`: the tsconfig files for the four TypeScript projects (client, server, shared, vite).
- `dist/`: build output, not committed.

Spill's own files:

- `src/shared/engine.ts`: every game rule. `src/shared/engine.test.ts`: the section 4 expectations.
- `src/server/desks.json`: the 36 desks with their answers. Server only.
- `src/server/core/desk.ts`: the day rule (`dayNumber`), the full desk for a day (`deskForDay`, server only), and `todaysDesk()`, which returns the desk without its answer. `TRICKS_ENABLED` lives here.
- `tools/generate-desks.ts`: makes more desks. Run from the repo root; it overwrites `src/server/desks.json`.
- `docs/`: the owner's brainstorming exports and hackathon checklist. Not part of the app, not committed.

## Decisions

Add one line here whenever we agree to change something the brief says.
