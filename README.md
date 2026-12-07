# Spill

The cat knocked the cup over. You have four napkins.

Spill is a daily puzzle that lives in a Reddit post. Everyone in the subreddit gets the same desk each day. Drop four napkins, let the coffee run for six steps, and see what you saved.

## How to play

1. Look at the desk from above: a puddle of coffee, some books, a laptop, a phone, a notebook and a cookie.
2. Tap empty tiles to drop your four napkins. Tap a napkin to pick it up again.
3. Press **Let it spill**. The coffee spreads one tile per step, up, down, left and right. It can't cross napkins or books.
4. Anything the coffee touches is lost. The laptop is worth 5, the phone 3, the notebook 2 and the cookie 1. Save all 11 for a spotless desk.

You get one scored try per desk. After that you can practise as often as you like. Logged-out visitors can practise too.

## Every day

- A new post goes up at 00:05 UTC with a new desk. There are 36 checked desks, easiest first. Every one has a layout that saves everything, and that layout is rare.
- Some days the cat has a trick: two cups at once, or a second cup that tips over at step 3.
- Old posts keep their own desk, so a missed day can still be played.

## The laptop the subreddit shares

The sign reads **Days since the cat got the laptop**. When a day closes, Spill looks at everyone who played that day's desk:

- if at least half of them saved the laptop, the count goes up by one;
- if not, the cat got it and the count goes back to 0;
- with fewer than 3 players, the sign stays where it is.

The app posts how the day went under that day's pinned results comment.

## After you play

- How rare your layout was, out of every possible way to place four napkins.
- Where you placed among today's players.
- **Where everyone put napkins**: the desk tinted by how often the subreddit used each tile.
- **Watch the perfect save**: one layout that saves everything, replayed.
- **Share my result**: posts your score from your account as a reply under the pinned results comment. It never says where your napkins went.
- Your streak of daily desks shows as your flair in the subreddit, for example `4-day streak`.

## Make a desk

After you play, you can make a desk of your own: place the cup, the books and the four things. Before you can post it, Spill tries every way to place four napkins on it. The coffee has to reach everything when no napkins are down, and the best four napkins have to save at least 8 of 11. One desk per player per day. It goes up as its own post, `Spill: u/you's desk`, and plays like the daily desk.

## For moderators

- Installing the app posts today's desk straight away, then a new one every day.
- The subreddit menu has **Create today's Spill post**, to post today's desk by hand. It is safe to run twice.
- The app setting **Day offset** is for testing only. Keep it at 0.

## How it was built

Devvit Web, with React and TypeScript on the client and a Hono server. Every game rule is a pure function in one file, `src/shared/engine.ts`, shared by the client (to animate the spill at once) and the server (to score it). The server checks and scores every layout itself, and a desk's answer never reaches a player who has not played it. Redis holds the attempts, the counts, the heatmap and the sign; the Devvit scheduler closes each day and posts the next.

The desk is a small 3D scene built with three.js from rounded boxes, cylinders and spheres: no models, no textures. It loads only when the game opens. Phones without WebGL, or too slow for it, get the same desk as hand-drawn SVG. The feed card is SVG only. There are no outside services.

## Credits

Fredoka, by The Fredoka Project Authors, under the SIL Open Font License 1.1 (`src/client/fonts/OFL.txt`). three.js and React under the MIT License, and the Devvit client libraries under the BSD 3-Clause License: their notices are in `public/licenses.txt`, which ships with the app. The art, the desks and the words are original.
