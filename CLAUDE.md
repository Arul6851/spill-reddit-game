# Spill

A daily Reddit game on Devvit Web, built for Reddit's Game of the Day hackathon. The cat knocks a cup over, the player drops four napkins, and the coffee spreads for six steps.

The full spec is imported here and is the source of truth: @SPILL_BRIEF.md

## Where we are

Update this section whenever a gate passes. A new session starts from here.

- Current step: feature freeze (8 Dec evening): fixes only. M9: the section 12 test list ran on the desktop preview (below); the phone run is the owner's. The final upload is v0.0.28 (9 Dec, 02:28 IST, after the 02:00 line with the owner's go-ahead). The owner submitted on Devpost on 9 Dec (about 03:30 IST) and filled in Reddit's developer feedback survey. Judging runs 9 to 16 Dec: change nothing on the app. The daily job runs by itself (live logs, read 10 Dec 16:30 IST): day 1 closed at 05:35 IST on 9 Dec (80% of 5 players saved the laptop, sign 1) and the day 2 post t3_1ygccqc went up; day 2 closed with fewer than 3 players (sign stays 1) and the day 3 post t3_1yh63x9 went up at 06:35 IST on 10 Dec. The 00:05 UTC run on 10 Dec left no log line, so the 01:05 UTC run did the day's work, as the hourly schedule intends. M5 is built: the 3D desk is the default view, the 2D desk the fallback.
- Gates checked on the desktop preview and in unit tests, phone checks pending: M2 (2D game), M3 (server, one scored attempt, counts, heat, record), M4 (posts own desks, daily job, triggers, menu action, sign rule), M7 (desks 3 and 5). Player-made desks (the stretch goal) are built. M1 passed. Section 12 on the desktop preview (8 Dec, v0.0.15 code): all ten pass, with three known gaps: the hint wraps to two lines at 360 px, 3D tiles are 46 x 40 px (2D tiles 45 x 45), and the boardroom card appears 4.8 s after the tap (the 7 by 7 card at 3.0 s). Item 8 rests on unit tests and the live hourly job; the first unattended new post is due at 05:35 IST on 9 Dec. M0: the playtest runs; the owner's phone check is pending.
- Live: the day 1 post is t3_1yfd2u3 on r/spilldesk_dev, made by the install/upgrade trigger. Every playtest upload re-runs the trigger and finds it (logged as `[spill] trigger at ...`).
- The subreddit also holds the template's M0 starter post, titled "Spill" (made by the template's install trigger on 7 Dec). It never stored a desk, so `getPost` gave it day 1's desk the first time it opened: same desks, same results (attempts are kept per desk), no pinned results comment. The daily job never uses it. The owner removed it as a moderator on 9 Dec, about 00:30 IST: the subreddit shows one day 1 post.
- Devpost: the text is in `docs/DEVPOST_DRAFT.md`, checked on 8 Dec against the official rules (judges may score from the text, images and video alone; the video is optional, under 1 minute, on YouTube, Vimeo, Facebook Video or Youku). Six gallery images (2400 x 1600) are in `docs/gallery/`, with the scripts that made them in `docs/gallery/src/` (see its HOW.md). All of `docs/` is private and never committed. If a fix changes what a slide shows, make the slides again (last remade 9 Dec, 02:30 IST, for v0.0.28). The description is `docs/DEVPOST_ABOUT.md` (Devpost's template headings). The demo video (`docs/video/spill-demo.mp4`, 50.6 s, 1920 x 1080, captions burned in, the game's own music and effects) and two thumbnails (`thumbnail-devpost.png` 2400 x 1600, `thumbnail-youtube.png` 1280 x 720) are in `docs/video/`. Its scripts, in `docs/video/src/`, run in order on a fresh preview server after `npm run build`: `record.mjs` plays the game in headless Chrome under virtual time (`vt.js`) and saves the phone frames, the caption marks, the taps and the sounds; `audio.mjs` renders the soundtrack offline from `sound.ts`; `compose.mjs` lays out the 1920 x 1080 stage and encodes it (it needs an ffmpeg with libx264 in `FFMPEG`). `thumbs.mjs` makes the thumbnails. The header of each script gives its usage.
- Installed: v0.0.28, a private upload of commit 061fc7a (9 Dec, 02:28 IST; the upgrade trigger found the day 1 post): v0.0.27 plus the bigger desks naming their five napkins (see Decisions). v0.0.27 was commit cc56727 (01:59 IST): v0.0.26 plus the spotless-save rule for player desks. v0.0.26 was commit 04653e9 (01:51 IST): v0.0.25 plus The desk you made opening its post. Player desks are now seen on Reddit: u/Proud-Author9020 made t3_1yg6xc0 at 01:35 IST and u/LibrarianLazy7588 made t3_1yg7are at 01:51 IST, with no errors. v0.0.25 was commit bd01c5c (01:39 IST): v0.0.24 plus the editor's new taps, − badges and six-step shading. v0.0.24 was commit ceee2c4 (01:18 IST): v0.0.23 plus the editor's rule ticks and Try a sample, and the logo on the feed card. v0.0.23 was commit 21cfe99 (01:04 IST): v0.0.22 plus a chevron on the career box. v0.0.22 was commit ed976e4 (00:51 IST): the title-screen home and the results page (see Decisions), checked in the desktop preview at 360 x 560 and 640 and 390 x 844, fresh, mid-hunt, one desk done, all done (lands on the results), logged out, and Play going straight to the desk. Before it, v0.0.21 (commit b9056ee, 00:32 IST): v0.0.18 (commit e819bfe, v0.0.17 plus the streak on every finished card) with the streak in its own tile with a flame (v0.0.20, commit 4c50f7a) and the 3D desk redrawing when napkins are taken away (see Decisions). The upgrade trigger ran at 00:32 IST and found the day 1 post (`day 1 (offset 0)`). The owner played v0.0.17 on a phone and found nothing to fix ("everything looks good till now on my phone"). v0.0.17 was commit 3ace761: everything in v0.0.16 (three desks a day, six spills per desk, the career, sound, the cat, More desks, the paper-slip result cards, ranking by spills then time, the home screen) plus the UX pass after the owner's phone test of v0.0.16 found no play button on a finished home screen (see Decisions): the home always plays something, one name per desk, no desk tabs, ticks and crosses on the home rows, back arrows at the top left, and the feed card's Play or See your results. v0.0.17 and v0.0.18 are checked in the desktop preview (every home state at 360 x 560 and 640 and 390 x 844, all three desks to the end, practice and back, the heatmap, More desks, the career page and the editor from the home and from a card, a player desk to the end, logged out, an old post, the feed card in each state, WebGL off). The installed day offset is 0 (the trigger logs `day 1 (offset 0)`). Watch logs with `npx devvit logs spilldesk_dev`. Starting `npm run dev` again puts a playtest build back on the subreddit; after any later change, upload and install again.
- Stopping `npm run dev` from a background task leaves `devvit.js playtest` and `vite build --watch` running (they hold port 5678 and keep reinstalling playtest builds). End them by process id.
- Notes for the next session:
  - App: `spilldesk`, owned by u/LibrarianLazy7588. Playtest subreddit: r/spilldesk_dev (created private: the owner must make it public before submitting). Playtest URL: https://www.reddit.com/r/spilldesk_dev/?playtest=spilldesk
  - Repo: https://github.com/Arul6851/spill-reddit-game (private). Push after each commit.
  - The template (reddit/devvit-template-react at a080d86, devvit 0.15.4) is in place. Type check, lint, tests and build all pass on Node 26.14.0.
  - `devvit-mcp` runs on Node 22 through a local-scope override (`fnm exec --using=22 npx.cmd -y @devvit/mcp`, in the owner's `~/.claude.json`). Its `better-sqlite3` has Windows builds only up to Node 22. The project `.mcp.json` is unchanged. If search fails with a NODE_MODULE_VERSION error, the old Node 26 process is still running: reconnect it with `/mcp`.
  - M1 changed two template tsconfigs, both needed: `tools/tsconfig.shared.json` turns off `noUncheckedIndexedAccess` (engine.ts has 19 index-access errors under it), adds Node types and `rewriteRelativeImportExtensions` (for the test's `./engine.ts` import). `tools/tsconfig.server.json` includes `*.json` so `desks.json` can be imported.
  - `tsc --build` skips files moved in with an old timestamp. If a moved file seems unchecked, touch it.
  - The template's `AGENTS.md` is stale (it names tRPC and scripts that do not exist). Trust `package.json` and the code. `README.md` is Spill's own (the hackathon needs it, and Devvit shows it on the app's listing).
  - Checked in the installed packages: `redis.set(key, value, { nx: true })` exists, so does `hSetNX`. There is no `zCount` or `zRevRank`. Redis and the Reddit API are enabled automatically when `devvit.json` has a `post` block, so no `permissions` entry is needed for them.
  - `devvit upload` installs on the subreddit only the first time. After every later upload run `npx devvit install <subreddit>`, or the subreddit keeps running the last playtest build and the old cron.
  - Still unknown: whether other accounts and logged-out visitors can open an unpublished app's posts. Check at M3 with a second account.
  - Seen on Reddit: the hourly job fires at :05 UTC (`[spill] daily job ran at 2026-12-07T22:06:04Z: day 1, post t3_1yfd2u3, created false`), so the scheduler keeps UTC. The first new daily post is due at 00:05 UTC on 9 Dec (05:35 IST): until then it is still day 1, so runs only find the day 1 post.
  - Seen on Reddit (9 Dec, 01:05 IST, the owner's screenshot): the streak flair, `Napkin associate, 1-day streak` beside u/LibrarianLazy7588. The subreddit is public, with three moderators: u/devvit-dev-bot (Devvit's playtest bot), the owner and u/spilldesk (the app). Not yet seen on Reddit: the share reply and the closing reply. Unit tests cover the reply logic. Not yet heard on a phone: the sound (every effect and the music were rendered offline and measured, nothing more).
  - Desktop preview: `npm run build`, then `node tools/preview/server.mjs . 5199` (real server core, in-memory Redis, seeded players), then `node tools/preview/shoot.mjs <outDir> tools/preview/example-steps.json` for 360 x 740 screenshots in headless Chrome. Pages take `?user=t2_x` (or `anon`) and `?post=t3_x`. Day 1's perfect layouts, for preview steps: desk-001 [2,10,13,18], bigdesk-001 [0,13,14,18,24], boardroom-001 [0,7,15,23,31]. The brief's section 4 test desk is not desk-001.

## Deadline

- Final upload: Wednesday 9 December 2026, 02:00 IST. Submissions close at 07:30 IST.
- Nothing can be changed during judging (9 to 16 December). Daily posts, scoring and the sign must run unattended.
- When time is short, cut in this order: desk editor, flair and Journeys, cat tricks, 3D view. Never cut the 2D game, the result card or the daily job.

## Hard rules

1. Never publish the app. Upload privately only. Never run any script that publishes or launches it publicly. Its name is listed under Commands.
2. No outside services: no external fetch, no AI or LLM calls at run time, no CDNs, no analytics.
3. `src/shared/engine.ts` holds every game rule. Import it; never re-implement a rule anywhere else. It may be changed when that makes the game better, but if a change alters any score, update `engine.test.ts` and regenerate `desks.json` in the same commit. `engine.test.ts` must pass before every upload.
4. `desks.json`, `desks-big.json` and `desks-table.json` are server-only. Client code never imports them. Never send `bestLayout` to a player who has no scored attempt on that desk.
5. The server trusts nothing from the client. Identity comes from the Devvit context. Validate with `isValidLayout`, then score with `simulate` on the server.
6. One scored attempt per player per desk, written once: the first spill. Later spills (up to `MAX_SPILLS` in all) only move the hunt for the perfect save. Never send `bestLayout` or the heatmap while a player's hunt on that desk is still open.
7. Original art only. No emoji, no icon fonts, no brand logos, no third-party images. Fonts are bundled locally with their licence.
8. Never guess a Devvit API. Check the template's code and the Devvit docs (the `devvit-mcp` server) first. If the docs disagree with the brief, follow the docs and tell me.

## How to work

- Build in the order of section 10 of the brief, one step at a time.
- Work in small slices. After each slice, run the type check and the tests, update the playtest, and tell me exactly what to check on my phone.
- Claude drives the build (see Decisions): check each gate yourself as far as a desktop playtest allows, then carry on to the next step. I check on my phone when I can and report problems, which come before new work.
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
- `src/server/desks.json`: the 36 standard desks (7 by 7) with their answers. `desks-big.json` (7 by 9) and `desks-table.json` (7 by 11): 36 long desks each. Server only.
- `src/server/core/desk.ts`: the day rule (`dayNumber`), the full desk for a day (`deskForDay`, server only), and `todaysDesk()`, which returns the desk without its answer. `TRICKS_ENABLED` lives here.
- `tools/generate-open-desks.ts` finds desks (any size or kind) and `tools/assemble-desks.ts` builds the three desk files from what it found. The header of each says how to run it. Long desks take seconds each to solve, so run several generators at once on different seeds. `tools/generate-desks.ts` is the brief's original generator, kept for reference: do not run it, it would overwrite `desks.json` with the old book-heavy desks.
- `src/server/core/game.ts`: load, submit, records, player desks. `daily.ts`: the daily job and the sign. `platform.ts`: the Devvit settings and Reddit calls. Routes in `src/server/routes/`.
- `src/client/Board.tsx` (the desk in SVG), `art.tsx` (hand-drawn pieces), `copy.ts` (section 6 copy), `Editor.tsx` (player desks), `Sign.tsx`.
- `src/client/sound.ts`: the music and every sound effect, synthesized with Web Audio. `game.tsx` is the only file that calls it.
- `src/client/Board3D.tsx`: the 3D desk in plain three.js, same props as `Board`. `game.tsx` imports it lazily; `?view=2d` on the game URL forces the 2D desk (for the preview only).
- `tools/preview/`: the desktop preview harness (not part of the app).
- `docs/`: the owner's brainstorming exports and hackathon checklist. Not part of the app, not committed.

## Decisions

Add one line here whenever we agree to change something the brief says.

Agreed 8 Dec 2026, when the owner handed the build over ("do what is best to win the hackathon"):

- Claude drives the steps and deploys the playtest itself. The owner checks the game on a phone when free.
- `engine.ts` may change if that makes the game better (hard rule 3 says how).
- Scores are shared as a reply under the pinned comment, written by the player after pressing the button, as the Devvit docs require (`runAs: 'USER'`, permission `SUBMIT_COMMENT`). On an unpublished app the reply appears as the app account for everyone but the owner; accept that.
- Feed card budget: 100 KB gzipped, no three.js. It is 512 px tall and 288 to 880 px wide, not 360 px.
- "Players today" rank and percent come from a 12-bucket score histogram in `stats:{deskId}`, because Redis here has no `zCount` or `zRevRank`.
- One idempotent "make sure today's post exists" function serves the install trigger, the daily job and the menu action.
- The pinned comment's id is stored in `post:{postId}`.
- Cron time zone is not documented: log the time the job runs at M4 and check it is 00:05 UTC. Superseded on 8 Dec (03:10 IST): the job now runs every hour at :05 (`5 * * * *`). It works out the day from UTC itself and every step is idempotent, so the first run after 00:00 UTC does the day's work, later runs finish anything a failed run left, and the scheduler's time zone no longer matters.
- Day offset is a subreddit number setting, default 0. Check the installed value at M9.
- No-scroll CSS applies to the game entry only, not the feed card.
- First-visit hint: localStorage at M2, the player's server record from M3 on.
- Devvit Journeys is dropped: it needs an extra package and app review, and drops events from unpublished apps.

Agreed 8 Dec 2026 overnight, under "aim for the main prize":

- `TRICKS_ENABLED` is on (M7 done). Days 1 and 2 keep the desks they had with it off.
- Player-made desks are built ahead of M5, because community-made content is what past winners had. The acceptance rule is `checkPlayerDesk` in `engine.ts`: one puddle of 1 to 3 touching tiles, one laptop (two tiles side by side), phone, notebook and cookie, at most 14 books, 6 steps and 4 napkins, everything gets wet with no napkins, and the best layout saves at least 8. The server checks again, allows one per player per day (`made:{userId}`), keeps the desk in `cdesk:{id}`, posts it as the app account titled `Spill: u/name's desk`, and pins its own results comment. Plays on player desks count in the record but never in the streak or the sign.
- The result view hides the steps line and pips; "Make a desk" sits in its header for logged-in players with a scored attempt.
- M5 decision (8 Dec, 02:40 IST): 3D is the default. Screenshots of every state (intro, napkins, spill, push-in, result, heatmap, perfect save, both cat tricks, all 36 desks) look clearly better than 2D. The game waits up to 1.5 s for the 3D chunk (148 KB gzipped, game view only) alongside the desk data, else it uses 2D. No WebGL, a lost context, or a median frame over 50 ms also switch to 2D without a word. The editor stays 2D. Tiles in 3D are about 46 by 40 px at 360 px wide (camera 60 degrees above the desk), a little under 44 px tall; the whole tile is the tap target. To go back to 2D everywhere, make `webgl()` in `game.tsx` return false.
- Every desk had its puddle on the top edge and the laptop near the bottom. The generator now turns or mirrors desk N by the (N-1) mod 8 symmetry of the square, so the coffee comes from the top, bottom, right and left in turn. Counts, best scores and best layouts are unchanged (checked by solving every desk again). Day 1 is untouched. The laptop can now lie across two tiles one above the other; the 2D art draws it turned.
- Streak flair is built (8 Dec, 03:20 IST), because the hackathon gives extra credit for flair and streaks. After a scored attempt, if the player's streak is at least 1, the server sets their user flair to `N-day streak` (oak background, dark text) with `reddit.setUserFlair` (checked in `@devvit/reddit`'s types; the docs server was down). It is best effort: a failure only logs `[spill] could not set the flair`. The app account can distinguish comments, so it is a moderator. Not yet seen on Reddit.
- On a daily post from an earlier day, the result card says "on this desk" instead of "today", and the feed card leaves out "today" and the next-desk time. The init payload carries the current day number (`today`) for this.
- The feed card of an old daily post or a player desk has a secondary button, `Today's desk: day N`, that opens today's daily post with `navigateTo` (the init payload's `todayPost`). The Devpost demo link will be days old by the end of judging, and this shows judges that a new desk is up.

Agreed 8 Dec 2026, midday, when the owner played it on a phone and found it "too simple and small":

- Three desks a day. A daily post holds its 7 by 7 desk (4 napkins, 6 steps), then the big desk (7 by 9, 5 napkins, 9 steps) and the boardroom table (7 by 11, 5 napkins, 11 steps). A desk opens when the one before it has a scored attempt (a finished practice round when logged out). Each has its own scored attempt, rank, heatmap and perfect replay, all under the desk's own id, so no Redis key changed. The long desks for a post come from its day number (`longDesksForDay`), so posts made before this change have them too.
- The sign, the streak and the flair count only the 7 by 7 desk. The long desks count as plays in the record. Player desks stay one 7 by 7 desk.
- Desks are always 7 wide. The engine reads the rows from the grid (`rowsOf`, up to `MAX_ROWS` 11). `W`, `H` and `TILES` are the standard desk's. No score on a 7 by 7 desk changed.
- The long desks' puddle is four tiles with six or seven empty neighbours, and the generator throws away any desk where the napkins can pen the coffee in by the cup. The first set had a three-tile puddle that five napkins could simply surround.
- `/api/init` returns `levels` (desk, `odds`, players, result) in place of one desk. `odds` (the score histogram, the total and the number of perfect layouts) goes to everyone: it is not the answer, and it replaces the client's own solve for the rarity line of a practice round. `/api/submit` and `/api/share` take `level`.
- The result card's main button is `Next: the big desk`. Desks after the first show the day total in place of the sign and the record. `Make a desk` moved from the header into the card. Reopening a post lands on the first desk not yet scored.
- Sound, which the brief ruled out: the owner asked for music and effects ("entertaining and funny"). Everything is synthesized in `sound.ts` with Web Audio: no audio files, no outside assets. It is on by default, starts at the first tap (browsers hold it back until then), and the speaker button in the header turns it off; the choice is kept in localStorage. The feed card stays silent.
- The spill on the boardroom table takes 11 steps, about 3.9 s, then 0.9 s before the card.
- The cat has a face (`CatFace.tsx`), next to the headline on the result card: furious when the desk is spotless, grumpy when the laptop is saved and something else is lost, pleased when it got the laptop, smug at a total loss. It is 2D on the card only, so neither desk view changed.
- `More desks` on the result card and the practice card (`More.tsx`, `/api/more`, `loadMore`): the newest 8 player desks and the daily posts of the last 7 days, each with its player count, opened with `navigateTo`. Player desks are listed in the Redis hash `cdesks` (post id to author, day and desk id), written when a desk is posted, and when an older one is first opened.

Agreed 8 Dec 2026, early afternoon, after the owner played three desks ("quite easy", "doesn't make me want to come back", "the books make it easy", then "like Queens: spill multiple times until the perfect layout"):

- No pivot to another game. The rules and the engine stay.
- The hunt. A desk gives six spills (`MAX_SPILLS`). The first is the scored attempt, exactly as before: it alone feeds the sign, the streak, the flair, the heatmap and the first-spill rank. After it the player moves napkins and spills again until the desk is spotless or the spills run out. The result is the spill that left it spotless (fewer is better; the server's time from the first spill to that one settles nothing yet but is shown). The hunt lives in the attempt hash (`spills`, `rows`, `solvedAt`, `ms`) and its outcomes in `hunt:{deskId}` (`s1` to `s6`, `x`). An attempt from before the hunt counts as one spill.
- While a hunt is open the server sends no `bestLayout` and no heat, and the card is the short one (score, squares, "Four spills left", `Spill again`). The full result card, the perfect save, the heatmap and sharing come when the hunt is over. The next desk still opens after the first spill.
- Squares: one row per spill, four squares for laptop, phone, notebook, cookie, filled when it stayed dry. They are on the cards and in the share reply (as a code block of ■ and □).
- Desks. Days 2 to 36 of `desks.json` and both long lists are new "open" desks: 3 to 6 books on the 7 by 7 desk, 6 to 12 on the long ones. The perfect save is a fence of napkins (with the edges and a book or two) that cuts the coffee off, not gaps plugged between books. Day 1's 7 by 7 desk is the brief's own, unchanged, because its post is live. Trick desks keep their days (two cups on 3, 7, ... 23; late cup on 5, 9, ... 25). The 7 by 7 desks are ordered by `climb` (how many single-napkin moves a hill-climbing player needs), the long ones by the share of layouts that save everything. The long desks' ids are `bigdesk-NNN` and `boardroom-NNN`: the earlier `big-NNN` and `table-NNN` had live attempts.
- Fences, measured 8 Dec evening (every layout tried; a perfect save that still saves everything with unlimited steps is a wall): on 23 of the 36 7 by 7 desks no wall saves everything, so the player has to judge how far the coffee gets. On the brief's original desks (v0.0.9) a wall worked on 28 of 36. The replayed perfect save is a wall on 5 of the 36 7 by 7 desks, and on most long desks (big 26, boardroom 20 of 36). All three of day 1's replays are walls, which is why the open desks first looked like "one trick every day". An earlier note here said every perfect save was a wall by the cup; that was wrong.
- The career (the owner asked for a story across days, like Krillion's depth). `shared/career.ts` holds ten titles from Unpaid intern to Chief napkin officer. A daily desk earns 1 point for its first spill and `7 - n` more when spill n leaves it spotless; player desks earn none, so they cannot be farmed. Points are `points` in `user:{id}`, and `gained` in the result payload says what the last spill earned. The finished result card shows a strip (title, bar to the next title, "Promoted" when it just changed) in place of the three record numbers, which moved to the career page (`Career.tsx`). The flair is now `Title, N-day streak`, set only after a spill that earned points.
- The cat also looks over the far edge of the 3D desk (`cat` in `BoardProps`, drawn by `Board3D` in its HTML layer, clipped at the desk's edge). It is pleased while it watches, grumpy once every napkin is down, smug from the moment something gets wet, and hidden when there is under 34 px of room above the desk. The 2D desk does not draw it.

Agreed 8 Dec 2026, late afternoon, when the owner found the result card wordy ("too many words", "a little more realistic"):

- The cards are a slip of paper torn off a pad (a torn top edge and a faint grain, drawn in CSS) and the finished desk's verdict is a rubber stamp in ink: `Spotless` in green or `The cat won` in red, next to the cat. The full headline stays for screen readers.
- Words cut, which departs from section 6.4: the hunt and practice cards use the first clause of the headline only (`Laptop saved.`, `The cat got the laptop.`, `Total loss.`); the desk shows what got wet. Rarity is `Beat 58% of layouts` or `1 of 7 perfect layouts`, the finished card says `First spill beat 58%`, the rank `3rd of 9 players` or `Beat 61% of 23`, the time `Took 1 min 5 s`. The sign's note is `44% saved it today`. Buttons: `Everyone's napkins`, `Perfect save`, `Share in comments` (it posts a reply as the player, so the footnote went), `Practice`. The career strip shows the title and bar only; the next title is on the career page. (The strip and the finished card's lines changed again the same evening: see below.)

Agreed 8 Dec 2026, evening, from the owner's list of result card fixes:

- The finished desk's verdict is a rubber stamp over the desk picture, sized to the desk: `Spotless` in green or `Cat wins` in red. Its row on the card is gone, so the desk is bigger. The cat now looks over the far edge of the 3D desk instead (furious or smug); on the 2D desk it is not drawn.
- The finished card draws the last spill (on a spotless desk, the one that saved everything), also after a reload. The server keeps that spill's napkins in the attempt hash (`last`) and sends them as `lastNapkins`; attempts from before fall back to the first spill.
- Career strip: the title, then the bar (points from before this spill faded, this spill's in solid green, never fully empty), then `+N today · M to <next title>`. After a promotion the line is `Promoted to <title>` with a short highlighter sweep.
- The squares have the four things drawn above their columns with the desk's own art, no words. Four or more rows get smaller squares.
- The finished card's big number is the spills used, on a lost desk too. The second line is `1 of N perfect saves` (`The only perfect save`) when spotless, `Best spill saved S of 11` when not. The rank is `3rd of 9 today` for two or more finishers (`3rd of 9 players` off today's daily post), `First to finish` alone.

Agreed 8 Dec 2026, evening, then the feature freeze:

- Finished hunts rank by spills to spotless, then by time (the server's time from the first spill to the one that left the desk spotless). Players spotless on the same spill k (2 to 6) are kept in a sorted set `hunttime:{deskId}:{k}`, scored by milliseconds; the hunt hash still holds the counts. Spotless on the first spill ties for first; hunts the cat won tie for last. Hunts finished before this join the order the next time their player opens the post, so day 1's ranks can be a little generous until then. The card keeps showing the time.
- The owner asked to put back the v0.0.9 desks, then kept today's desks after the fence numbers above.
- Feature freeze from here: fixes only, then the test list, the README and the Devpost draft, and the final upload.

Agreed 8 Dec 2026, about 19:00 IST, from the owner's phone test ("there is no homepage", "no option to go back home" after the third desk):

- The game view opens on a home screen for the post (`Home.tsx`). It shows:
  - "Spill" and the post title;
  - the feed card's scene with the pitch line under it (the line is hidden under 600 px tall);
  - the sign;
  - one row per desk: its badge, its name, and how it stands (napkins and steps, spills left, spotless in N, the cat won, or opens after the desk before);
  - one big button for the next step: "Play your desk", "Back to the big desk", or "More desks" once all are done, with "Next desks in N h." on today's post;
  - small links: the career title, More desks, Make a desk, Today's desk on old posts, and Log in to make it count.
- Each desk has a house button left of its title. It is disabled during the spill.
- The last finished card has Home where the others have Next.
- More desks, the career page and the editor go back to where they were opened from.
- The long desks' titles drop "Day N:" (now "The big desk" and "The boardroom table"), so the title stays on one line next to the house.
- The greeting meow is gone: the paw's opening now always follows a tap.
- The feed card reads the post again when it regains focus, so it shows what was just played. Devvit's note on expanded mode says to use the window focus event for this.

Agreed 8 Dec 2026, about 21:30 IST, from the owner's phone test of v0.0.16 ("there is no play button in home screen", "make sure everything is consistent and easy to understand and navigate"). The owner had finished all three desks, so the home's big button said "More desks":

- The home's big button always plays something: "Play your desk" or "Play the big desk" (fresh or under way alike), then "Play more desks" once all are done, or "Play today's desks" on an old post or a player desk. A logged-out player who has practised every desk gets "Log in to make it count".
- One name per desk everywhere: "Your desk", "The big desk", "The boardroom table", "u/name's desk" (`deskName` in `copy.ts`). The desk's header shows that name; the day's title stays on the home screen and the feed card. A desk the player made is "The desk you made", never "Your desk".
- The desk tabs are gone: the home screen is the one place to switch desks, and the board gets their room. The home rows show a tick (spotless), a cross (the cat won), a stained desk (spills left) or a plain desk; the bare spill numbers read like list numbers.
- The feed card's button opens the home screen, so it says "Play" until every desk is done, then "See your results". The line under it says where the player stands ("Five spills left on the big desk."). Its secondary button is "Today's desks: day N".
- The desk's line says "Spill N of 6." from the first spill, on its own line.
- More desks, Your career and Make a desk have a back arrow at the top left, where a desk has its house. The practice card's button is "Back to your result", as after the heatmap and the perfect save.
- The home links are "Your career" (it was the bare title), More desks, Make a desk or The desk you made, Today's desks, and Log in to make it count.
- Reopening a desk with spills left puts down the last spill's napkins, as "Spill again" does.
- Fix: coming back to the result card from practice, the heatmap or the perfect save no longer puts back the career record from when that result arrived.
- If a large text setting makes the home screen too tall, it scrolls instead of hiding the button.

Agreed 8 Dec 2026, about 22:10 IST, after checking the official Devpost pages (they list streaks and a place to comment among suggested end-screen options):

- The career strip on every finished card shows the player's streak on the right of the title, for example `2-day streak`, and leaves it out at 0. The server already sends 0 once a day is missed.

Agreed 9 Dec 2026, about 00:40 IST, when the owner found the streak inside the career box confusing ("they are not interrelated") and asked for a fire icon:

- The streak has its own tile beside the career box: a hand-drawn flame (`Flame` in `Career.tsx`, lost red with a paw-orange core), the number of days, and "day streak" under it. It is left out at 0. The career box keeps the title and the bar; the line "+N today · M to <next title>" or "Promoted to <title>" sits under both tiles, because at 360 px it does not fit beside the streak tile. Both tiles open the career page. The card is about 5 px taller than before, and still fits 360 x 640.
- Fix, from the owner's phone: Clear napkins, or tapping a napkin to pick it up, left the napkins on the 3D desk until the next tap (the 3D desk draws only while something moves, and taking napkins away started no animation). `setNapkins` in `Board3D.tsx` now always draws.

Agreed 9 Dec 2026, about 00:50 IST, when the owner found the home screen cluttered and like "another report page" ("there should be only a play button and if they have played already, then move to report page, else directly navigate to play screen", "a proper hero section ... maybe like a logo"):

- The home is a title screen (`Home.tsx`), top to bottom:
  - the day's title and the sound button;
  - a drawn logo: the word Spill on a coffee puddle beside the tipped cup;
  - the feed card's scene, with the paw and the cup gently moving;
  - the pitch line;
  - three small desk tiles. The next one bobs, and ticks, crosses and dashes show how each went;
  - one line on where the player stands;
  - one button. It is `Play` (straight to the next desk's opening) until all three are done, then `See your results`, or `Log in to make it count` for a logged-out player who has practised them all.

  Its links are See your results (once played), Log in to make it count or Practise again (logged out), and Today's desks: day N.
- The old home list moved to a results page (`Report.tsx`). It holds:
  - the desk rows;
  - the career strip with the streak tile;
  - the sign;
  - a button: Play the big desk, Play more desks or Play today's desks;
  - links: More desks, Make a desk, Today's desks.

  A logged-in player who has finished every desk lands on it when the post opens, and its back arrow goes to the title screen. The house on a desk and Home on the last card go to wherever the player lands.
- Your career is no longer a home link: the career strip on the results page and on every finished card opens it.
- The career box has a chevron on the right, as the desk rows do: the owner found it did not look tappable, which hid the career page (9 Dec, about 01:05 IST).

Agreed 9 Dec 2026, about 01:20 IST, when the owner could not post a desk ("post button is greyed out", "I am not sure which checks have failed") and noticed the feed card still had the old look:

- The editor ticks off the four rules under the desk: The cup, All four things, Coffee reaches all, A save of 8 or more. `checkPlayerDesk` now says which rule failed (`stage`), and the line under the ticks gives the reason. The reach reason now says "in six steps".
- A `Try a sample` button, in place of Clear desk while the desk is empty, fills in one of three ready-made desks (`src/shared/samples.ts`, each checked in `engine.test.ts`). A player can post it as it is or change it. This makes Make a desk testable in two taps.
- The feed card has the title screen's logo with the day's title under it, then the scene, the pitch, the sign and the button. The logo moved to `art.tsx`.
- Editor taps, from the owner's phone (9 Dec, about 01:35 IST: "if i touch an element in the desk, it gets replaced ... that shouldnt happen"). Tapping a thing on the desk never replaces it. The first tap chooses its kind in the top bar. Everything of the chosen kind shows a "−" badge in its own colour (books in their cover colour), and the next tap on one takes it off; the eraser takes anything off at once. Tapping an empty tile moves the laptop, phone, notebook or cookie there, or adds a book or a coffee tile. The laptop only goes where two tiles side by side are free. The desk shades the tiles the coffee reaches in six steps with no napkins (`range` on `Board`), because the owner thought "Coffee reaches all" was wrong. It was right (checked with step maps); the six-step reach was invisible.
- "The desk you made" (on the results page, a finished card and More desks) opens that desk's post. It used to reopen the editor, which showed an empty desk, because the editor knows only the post's link (owner's phone, 9 Dec, about 01:50 IST). One desk per player per day is unchanged, and the owner's first player desk posted on Reddit with no problems.
- Player desks must have a spotless save (`PLAYER_DESK.minBest` is 11, not 8), from the owner's question (9 Dec, about 01:55 IST): "we need to check if there is a valid solution for a puzzle created by a player". This departs from the brief (section 11: best at least 8) and the earlier decision above. Since the hunt, a spill counts only when it saves all 11 points. So a desk whose best was 8 to 10 could never be finished, and every player would end with "the cat won". The check still tries every layout, so desks with no books, or with something too close to the cup, are refused when no layout saves everything. The editor's fourth rule reads "A spotless save". Desks posted before this (the two on 9 Dec) keep whatever best they had.

Agreed 9 Dec 2026, about 02:15 IST, when the owner noticed the game said four napkins everywhere while the bigger desks have five ("4 napkins mentioned actually sounds good and better but the only issue is the consistency with the actual game"):

- The pitch keeps "You have four napkins.": it is the 7 by 7 desk's count, and every player starts there. The bigger desks name their own count where they come up. The title screen and the feed card say "Next: the big desk, with five napkins." (`nextDesk` in `copy.ts`). The big desk and the boardroom table show "Five napkins on this desk." until their first spill (`napkinsHere`), in the line that then says "Spill 2 of 6.", so the desk keeps its size and those two desks never show "Spill 1 of 6.". The README's how-to-play line and the Devpost pitch say five on the bigger desks. Copy only. It went up as v0.0.28 after the 02:00 line, with the owner's go-ahead.
