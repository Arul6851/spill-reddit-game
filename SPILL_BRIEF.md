# Spill: build brief

A daily Reddit game for Reddit's Game of the Day hackathon, built on Devvit Web.

**Deadline:** Tuesday 8 December 2026, 6:00 PM Pacific = **Wednesday 9 December, 7:30 AM IST**. Nothing can be changed during judging (9 to 16 December), so the game must run by itself for nine days.

---

## 0. How to use this brief

You are the coding agent. This file is the source of truth for what to build.

- Build in the order of section 10. Do not start a step until the one before it runs on a phone inside Reddit.
- Three files come with this brief and are already verified. Use them as they are:
  - `engine.ts`: the game rules as pure functions. Put it in `src/shared/`.
  - `desks.json`: 36 checked desks in play order. Put it on the **server side only**, because it contains the answers.
  - `generate-desks.ts`: the script that made `desks.json`. Put it in `tools/`. You only need it to make more desks.
- If something here conflicts with the current Devvit docs, the docs win. Tell the owner what you changed.
- Anything not in this brief is out of scope. Section 11 lists what not to build.

---

## 1. The game

The cat has knocked a cup of coffee over on a desk. The player has four napkins and one chance to save what is on the desk.

**The feed-card pitch:** "The cat knocked the cup over. You have four napkins."

One round takes about 45 seconds:

1. The player sees a desk from above: a puddle, some books, a laptop, a phone, a notebook and a cookie.
2. They tap empty tiles to drop four napkins.
3. They press "Let it spill". The coffee spreads one tile per step for six steps. It cannot cross books or napkins.
4. One result card shows what they saved, how rare their layout was, how they did against other players, and whether the subreddit is keeping the laptop alive.

Everyone gets the same desk each day. Each player gets one scored attempt per desk, then unlimited practice.

---

## 2. Hard rules from the hackathon

- **Platform:** Devvit Web. The game runs inside a Reddit post.
- **Do not publish the app.** Upload it and keep it private. Never run the template's publish or launch script.
- **No changes during judging.** Daily posts, the sign and the scoring must all work unattended.
- **Judges score by playing the demo post**, so the post must explain itself in the first ten seconds.
- **README.md in the repo root** describing the game and how to play.
- **Own or license everything.** Original art only. No brand logos, no copyrighted characters, no third-party images. Bundle any font locally with its licence file.
- **No calls to outside services.** No external fetch, no AI or LLM at run time, no CDNs, no analytics. Everything lives in Devvit (server, Redis, scheduler, Reddit API).
- **Follow the Devvit Rules.** In particular: the server checks every request, identity comes only from the Devvit context, and scores are shared as replies under one comment the app pins, never as top-level comments.

What the judges weigh, equally: delightful UX, polish, "Reddit-y" (community-minded, its own identity), and daily content. Their one-line test: would someone want to play this every day?

---

## 3. Working rules

- **One workflow, flawless.** Feed card, place napkins, spill, result card. Bugs anywhere else are acceptable. Before adding anything, ask: does this make the first play better? If not, skip it.
- **Do not harden side paths.** No extra tests, abstractions or edge-case handling beyond what this brief asks for.
- **Never guess a Devvit API.** Read the template's own code and README first. If the Devvit MCP docs server is connected, use it for every platform question (server routes, Redis, scheduler, creating posts, comments, flair, context).
- **Small slices.** After each slice, run the playtest and check it on a real phone in the Reddit app, not only in a desktop browser.
- **Mobile first.** Portrait, 360 px wide and up. The game view never scrolls. Tap targets are at least 44 px.
- **It must not look machine-made.** Follow section 9 exactly. No emoji in the UI, no default component-library look, no gradient buttons, no stock card layouts.
- **Words:** sentence case, short, dry. No exclamation marks. Use the copy in section 6 as written.

---

## 4. Game rules (exact)

All rules are implemented in `engine.ts`. Do not re-implement them anywhere else. The client and the server both import this file.

- **Board:** 7 columns by 7 rows. `grid` is a 49-character string, row by row from the top-left.
  - `.` empty desk, `B` books, `L` laptop (two tiles side by side), `P` phone, `N` notebook, `C` cookie, `~` the first puddle, `2` the second cup (trick days only).
- **Napkins:** up to `napkins` (4), on empty tiles only.
- **Spread:** puddle tiles are wet at step 0. At each step, coffee moves to the tiles directly above, below, left and right of every wet tile, unless that tile is books or a napkin. Items do not block coffee. It runs for `steps` steps (6, or 5 on two-cup days).
- **Second cup:** `2` tiles become wet at step `cup2Start` (0 on two-cup days, 3 on late-cup days), or earlier if the first coffee reaches them.
- **Scoring:** laptop 5, phone 3, notebook 2, cookie 1. An item is lost if any tile it covers gets wet. The maximum is 11.
- **Layout rarity:** `solve()` tries every possible layout (about 40,000). `desks.json` already stores the result for each desk: `best`, `total`, `hist`, `bestCount`, `bestLayout`. Use `betterThanPercent(hist, total, score)` for the rarity line.

Functions you will call:

| Function | Use |
|---|---|
| `isValidLayout(puzzle, napkins)` | Server: reject bad input |
| `simulate(puzzle, napkins)` | Client: animate. Server: score. Returns `wetAt` per tile, `score`, `laptopSaved`, `saved`, `lost` |
| `betterThanPercent(hist, total, score)` | Rarity line on the result card |
| `solve(puzzle)` | Only for player-made desks (stretch) and the generator |

**First task: write `engine.test.ts`** with this desk and these exact expectations. If any fail, stop and tell the owner.

```
grid:    "...~~..B..~...N.....C..BB...PB.....BB..LLB.....B."
steps:   6      napkins: 4

solve():  total 40920, best 11, bestCount 7, noNapkins 0
          hist [26945, 56, 0, 4811, 2, 8368, 197, 0, 265, 8, 261, 7]
simulate(puzzle, [5, 11, 15, 17]).score   = 11, laptopSaved true
simulate(puzzle, [13, 15, 18, 19]).score  = 11
simulate(puzzle, []).score                = 0
betterThanPercent(hist, 40920, 5)  = 77
betterThanPercent(hist, 40920, 11) = 99
isValidLayout(puzzle, [7])   = false   (books)
isValidLayout(puzzle, [5,5]) = false   (duplicate)
```

---

## 5. Daily content

- `desks.json` holds 36 desks in play order. Day 1 is the easiest and they get harder. Every desk has a layout that saves everything, and that layout is rare.
- `kind` is `plain`, `two-cups` or `late-cup`. Trick desks sit on the odd days from day 3 to day 25, alternating two-cups and late-cup.
- **Day number:** `day = max(1, floor((nowUTC - 2026-12-08T00:00:00Z) / 24h) + 1)`. Day 1 is Tuesday 8 December (UTC).
- **Today's desk:** `desks[(day - 1) % desks.length]`.
- **Flag `TRICKS_ENABLED`:** if false, filter the list to `kind === "plain"` before picking. Leave it false until step M7 is finished.
- **A post owns its desk.** When a post is created, store which desk it uses. Old posts stay playable with their own desk forever.
- **Never send `bestLayout` to a client that has no scored attempt on that desk.**

Day titles, cycling: Deadline day, The 3 pm slump, Budget review, Inbox zero, Late for a call, Quiet Friday, Sunday reset, Monday stand-up, Quarter end, Out of office.

Post title format: `Spill, day 12: Deadline day`.

---

## 6. Screens and copy

### 6.1 Feed card (what people see while scrolling)

- Static and light. No three.js here. It must fit without scrolling and appear at once.
- Shows: a simple illustration (cat paw on a tipping cup, laptop nearby), the title and day, the pitch line, the sign, and one button.
- Sign: `Days since the cat got the laptop: 4`
- Button: `Play` if the player has no scored attempt, otherwise `See your result` with the line `You saved 8 of 11 today`.

### 6.2 Game view

- Top: day title, napkins left as four pips, and `Coffee spreads 6 steps`.
- Middle: the desk.
- Bottom: primary button `Let it spill`, secondary `Clear napkins`.
- First visit only, one line under the title: `Tap tiles to drop napkins. Coffee can't cross napkins or books.`
- Tapping a napkin picks it up. A fifth tap on an empty tile does nothing except pulse the pips.
- Opening beat, 1.5 seconds, skippable by tapping: the cat's paw pushes the cup over and the puddle appears.
- Trick days add one line: `Two cups today.` or `The second cup tips at step 3.` The second cup shows a small `3` on late-cup days.

### 6.3 The spill

- About 350 ms per step. Wet tiles fill in from the direction the coffee came from.
- A lost item tints and shakes once. A saved item gets a small tick at the end.
- 3D view only: when coffee is one tile from the laptop, the camera pushes in slightly.
- Start the animation from the client's own `simulate()` at once, and send the layout to the server at the same time. The server's result is the official one.

### 6.4 Result card (one card, never a second end screen)

In this order:

1. **Headline**, chosen by outcome:
   - everything saved: `Spotless. The cat is furious.`
   - laptop saved, something lost: `Laptop saved. The cookie didn't make it.` (name the lost items)
   - laptop lost, something saved: `The cat got the laptop. You saved the phone.` (name the saved items)
   - nothing saved: `Total loss. The cat is very pleased.`
2. **Score:** `8 of 11`
3. **Rarity:** `That beats 78% of all 40,920 ways to place four napkins.` If perfect: `One of only 7 layouts that save everything.`
4. **Other players:** fewer than 10 players: `3rd of 8 players today`. Otherwise: `Better than 61% of 23 players today`.
5. **The sign:** `So far, 58% of players have saved the laptop today.` and `Days since the cat got the laptop: 4`
6. **Your record:** streak, laptops saved, and average rarity.
7. **Buttons:** `Where everyone put napkins` (tints the desk by how often each tile was used), `Watch the perfect save` (replays `bestLayout`), `Practice again`, `Share my result`.

Share text, posted as a reply under the app's pinned comment: `Day 12: saved 8 of 11, better than 78% of layouts. Laptop survived.` It never reveals where the napkins went.

Logged-out players can practise. Show `Log in to make it count.`

---

## 7. The cat and the sign

This is what makes the game about the community rather than one player.

- The whole subreddit shares one laptop. The sign reads `Days since the cat got the laptop: N`.
- When a day closes (the daily job, section 8), look at the scored attempts on that day's desk:
  - fewer than 3 players: the sign does not change;
  - at least half saved the laptop: N goes up by 1;
  - otherwise: N goes back to 0.
- The app then replies under yesterday's pinned comment:
  - `Day 12 is closed. 58% of 31 players saved the laptop. Days since the cat got the laptop: 5.`
  - `Day 12 is closed. Only 41% of 27 players saved the laptop, so the cat got it. The count is back to 0.`
- The game must stay fun for someone who ignores all of this.

---

## 8. Server

Follow the template's patterns for routes, Redis and scheduled jobs. The names below describe behaviour, not exact API calls.

### Data (Redis)

| Key | Holds |
|---|---|
| `post:{postId}` | desk id, day number, kind (`daily` or `community`) |
| `attempt:{deskId}:{userId}` | the one scored attempt: napkins, score, laptopSaved, betterThan, time. Write once (use a set-if-absent operation) |
| `stats:{deskId}` | played, laptopSaved, perfect |
| `heat:{deskId}` | tile index to number of napkins placed there |
| `scores:{deskId}` | sorted set of players by score |
| `user:{userId}` | plays, laptopsSaved, perfects, streak, bestStreak, lastDay, betterThanSum |
| `office` | daysSince, lastClosedDay |
| `daily:current` | day, postId, deskId |

### Routes

- **Load** (on opening a post): returns the desk without its answer, the sign, and the player's record. If the player already has a scored attempt, also returns the full result payload below.
- **Submit** `{ napkins }`:
  1. Read the user from the Devvit context. No user means practice only.
  2. `isValidLayout`, otherwise reject.
  3. If an attempt exists, return it unchanged.
  4. `simulate`, store the attempt write-once, update stats, heat, scores and the user record. Update the streak only if this is today's daily desk.
  5. Return the result payload.
- **Share:** posts the share text as a reply under the pinned comment.
- **Result payload:** outcome (`wetAt`, score, saved, lost, laptopSaved), the napkins, rarity (`betterThan`, `bestCount`, `total`), today's players (count, rank, percent beaten, percent who saved the laptop), `heat`, `bestLayout`, `hist`, the sign, and the player's record.

### Daily job (scheduler, 00:05 UTC every day)

1. Close yesterday: apply the sign rule and post the closing reply.
2. Work out today's day number and desk.
3. Create today's post and store its desk.
4. Add the app's pinned comment: `Results for day 13. Share yours below.`

Also add a moderator menu action, `Create today's Spill post`, that runs steps 2 to 4 by hand, and create the first post when the app is installed. The job must be safe to run twice in one day.

For testing only, allow a day-offset setting so you can step through several days. It must be 0 in the final upload.

---

## 9. Look and feel

**Identity:** a warm paper-craft desk seen from above. Chunky rounded shapes, flat colour, soft edges. One mischievous paw.

**Palette (use only these):**

| Use | Colour |
|---|---|
| Background | `#F3E9DC` cream |
| Desk | `#D9B48A` oak, edge `#B98E63` |
| Text and outlines | `#2B2118` |
| Coffee | `#4A2C1A`, highlight `#7A4A2B` |
| Napkin | `#FFFDF7` |
| Saved | `#2F8F6B` |
| Lost | `#C2452D` |
| Books | `#3D5A80`, `#9C6644`, `#6B8F71` |
| Paw | `#F2A65A` with `#FFFDF7` toes |

**Type:** one rounded display font for titles and numbers, bundled in the repo with its licence. System font for everything else. Two weights only.

**2D view (build first, keep forever as the fallback):** the desk as a grid of rounded tiles, drawn with HTML or SVG. Items are simple flat icons drawn in SVG by hand, not emoji and not an icon font.

**3D view (step M5):**
- Plain three.js, loaded only when the game view opens. No react-three-fiber, no physics engine, no model files, no textures.
- Orthographic camera tilted about 50 degrees. One hemisphere light and one directional light. No shadow maps: use a dark, transparent blob under each object.
- Everything is built from boxes, cylinders and spheres: a stack of books, a laptop (base plus tilted screen, no logo), a phone, a notebook, a cookie, a tipped cup, napkins that flutter down, a paw made of a capsule and four toe spheres.
- Coffee is one flat, glossy rounded tile per wet square that grows in from its source side.
- Cap the device pixel ratio at 2. Render only while something is moving.
- Tile picking by raycast onto the desk plane.
- If WebGL is missing or the frame rate is poor, switch to the 2D view without telling the player.

**Motion:** quick and soft. Napkin drop 200 ms, spill 350 ms per step, result card slides up once. Respect reduced-motion settings by cutting to end states.

**Speed:** feed card under 100 KB with no three.js. Game view usable within 2 seconds on a mid-range phone.

**No sound** in this version.

---

## 10. Build order

Times are India time. Move to the next step only when the gate passes.

| Step | When | What | Gate |
|---|---|---|---|
| M0 | Mon 19:30 to 21:00 | Create the project from Reddit's React template for Devvit Web. Log in, run the playtest, make the test subreddit public, upload once. Connect the Devvit docs. | A post from the template opens on a phone |
| M1 | Mon 21:00 to 22:00 | Add `engine.ts`, `desks.json`, `engine.test.ts` | All tests in section 4 pass |
| M2 | Mon 22:00 to 01:00 | 2D game on the client only: desk, napkins, spill animation, a plain result line | Playable on a phone inside Reddit |
| M3 | Tue 08:00 to 10:30 | Server: load, submit, one scored attempt, stats, heat, scores, record. Result card with real numbers | A second account sees its own state and both appear in the counts |
| M4 | Tue 10:30 to 12:00 | Posts own their desk. Daily job, menu action, install trigger, the sign | With the job set to run every few minutes, three "days" pass correctly. Then set it back to 00:05 UTC |
| **A** | **Tue 12:00** | **Checkpoint: the whole game works in 2D and the demo post is live.** Owner starts the Devpost draft. | |
| M5 | Tue 12:00 to 16:00 | 3D desk, paw opening, camera push-in. 2D stays as the fallback | **At 16:00:** if 3D is not clearly better than 2D on a phone, stop and polish 2D instead |
| M6 | Tue 16:00 to 18:00 | Result card polish: heatmap, perfect-save replay, record, final copy. Feed card art | The result fits one screen on a small phone |
| M7 | Tue 18:00 to 19:30 | Cat tricks: draw the second cup, the two hint lines, the paw returning at step 3. Set `TRICKS_ENABLED` true | Desks 3 and 5 play correctly |
| M8 | Tue 19:30 to 21:00 | Pinned results comment, share reply, closing reply. Then, one hour each at most and only if simple: streak flair, Devvit Journeys | A shared result appears under the pinned comment |
| M9 | Tue 21:00 to 23:30 | README, final upload, fresh demo post, full test list (section 12) | Every item in section 12 passes |
| Buffer | Tue 23:30 to Wed 02:00 | Fixes only | **Final upload by Wed 02:00. Do not touch it after that.** |

The first unattended daily post should appear at **Wed 05:35 IST** (00:05 UTC). If it does not, use the menu action and fix the job before 07:30.

---

## 11. Do not build

Sound. Settings. Profile pages. Tutorials beyond the one hint line. Multiple modes. Real-time play. Payments. Achievements. Weekly tournaments. Dark mode. Translations. Notifications. A tilted-desk trick. Any AI feature. Any outside API.

**Player-made desks are a stretch goal only**, and only if M0 to M9 are finished by Tue 21:00. If built: an editor to place books, the four items and the cup on the grid; the server runs `solve()` and accepts the desk only if doing nothing scores 0 and `best` is at least 8; it posts as `Spill: u/name's desk`; one per player per day; no free text anywhere.

---

## 12. Test list (on a phone, in the Reddit app, then on desktop)

1. The feed card fits without scrolling, shows the sign, and appears at once.
2. A first-time player understands what to do from one line of text.
3. Napkins can be placed and picked up with a thumb.
4. The spill takes under 4 seconds and one result card appears.
5. Reopening the post shows the same result. A second scored attempt is impossible. Practice works.
6. A second account has its own state. Player counts and the heatmap include both.
7. A logged-out visitor can practise and is asked to log in.
8. The daily job creates the next post and handles all three sign cases.
9. Yesterday's post still shows yesterday's desk.
10. No console errors, no requests to outside domains, and the 2D fallback works with WebGL turned off.

---

## 13. Owner's checklist (human tasks)

- Reddit developer account, app name, test subreddit set to **public**, under 200 members.
- From Tuesday 18:00, ask 8 to 10 friends to play the day 1 post so the counts and heatmap are not empty.
- **README.md:** what the game is, how to play in four lines, what happens each day, how the sign works, how it was built, licences for fonts.
- **Devpost page:** lead with the cat and the pitch line. Then: why it needs Reddit (the shared laptop, where everyone put napkins), daily content (36 checked desks, each with a provable perfect save, plus the cat's tricks), how it was built. Add the app listing link, the subreddit and the demo post link.
- **Video, under 60 seconds:** (1) feed card with the sign, (2) the paw pushes the cup, (3) four napkins go down, (4) the spill stops one tile short of the laptop, (5) the result card, (6) where everyone put napkins, (7) the next day's post with the sign one higher.
- Fill in Reddit's developer survey for the feedback award.
- Submit by **Wednesday 03:00 IST**, not at the deadline.
