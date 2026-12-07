# Spill

A daily Reddit game on Devvit Web, built for Reddit's Game of the Day hackathon. The cat knocks a cup over, the player drops four napkins, and the coffee spreads for six steps.

The full spec is imported here and is the source of truth: @SPILL_BRIEF.md

## Where we are

Update this section whenever a gate passes. A new session starts from here.

- Current step: M0
- Last gate passed: none
- Notes for the next session: none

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

Fill these in from `package.json` during M0 and keep them current.

- Playtest:
- Type check:
- Tests:
- Upload (private):
- Never run:

## Project layout

Fill this in from the template during M0. Planned additions:

- `src/shared/engine.ts` and `src/shared/engine.test.ts`
- `desks.json` on the server side only
- `tools/generate-desks.ts`

## Decisions

Add one line here whenever we agree to change something the brief says.
