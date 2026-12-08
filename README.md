# Spill

The cat knocked the cup over. You have four napkins.

Spill is a daily puzzle that lives in a Reddit post. Everyone in the subreddit gets the same three desks each day, each longer than the last. Drop your napkins, let the coffee run, and see what you saved.

## How to play

1. Look at the desk from above: a puddle of coffee, some books, a laptop, a phone, a notebook and a cookie.
2. Tap empty tiles to drop your four napkins. Tap a napkin to pick it up again.
3. Press **Let it spill**. The coffee spreads one tile per step, up, down, left and right. It can't cross napkins or books.
4. Anything the coffee touches is lost. The laptop is worth 5, the phone 3, the notebook 2 and the cookie 1. Save all 11 for a spotless desk.

You get one scored try per desk. After that you can practise as often as you like. Logged-out visitors can practise too.

## Three desks a day

Each daily post holds three desks. A desk opens when you have played the one before it.

| Desk | Size | Napkins | Coffee spreads |
|---|---|---|---|
| Your desk | 7 by 7 | 4 | 6 steps |
| The big desk | 7 by 9 | 5 | 9 steps |
| The boardroom table | 7 by 11 | 5 | 11 steps |

Every desk scores out of 11, so a perfect day is 33. On the long desks five napkins can be placed in one to four million ways, and only a few hundred of them save everything.

## Every day

- A new post goes up at 00:05 UTC with three new desks. There are 36 checked desks of each size, easiest first. Every one has a layout that saves everything, and that layout is rare.
- Some days the cat has a trick: two cups at once, or a second cup that tips over at step 3.
- Old posts keep their own desk, so a missed day can still be played.

## The laptop the subreddit shares

The sign reads **Days since the cat got the laptop**. When a day closes, Spill looks at everyone who played that day's desk:

- if at least half of them saved the laptop, the count goes up by one;
- if not, the cat got it and the count goes back to 0;
- with fewer than 3 players, the sign stays where it is.

The app posts how the day went under that day's pinned results comment.

## After you play

- How rare your layout was, out of every possible way to place the napkins.
- Where you placed among today's players.
- **Where everyone put napkins**: the desk tinted by how often the subreddit used each tile.
- **Watch the perfect save**: one layout that saves everything, replayed.
- **Share my result**: posts your score from your account as a reply under the pinned results comment, with your day total once you have played more than one desk. It never says where your napkins went.
- **Next**: the day's next desk, and your day total out of 33.
- **More desks**: the desks players have made and the daily posts of the last week, each with how many have played it.
- Your streak of daily desks shows as your flair in the subreddit, for example `4-day streak`.

## Sound

The game has music and sound effects: the cat, the cup, each step of the spill, and the cat's opinion of your result. The speaker button in the corner turns them off and on, and your choice is remembered. Every sound is made in the browser as the game runs. There are no audio files.

## Make a desk

After you play, you can make a desk of your own: place the cup, the books and the four things. It is a 7 by 7 desk with four napkins. Before you can post it, Spill tries every way to place them. The coffee has to reach everything when no napkins are down, and the best four napkins have to save at least 8 of 11. One desk per player per day. It goes up as its own post, `Spill: u/you's desk`, and plays like the daily desk.

## For moderators

- Installing the app posts today's desk straight away, then a new one every day.
- The subreddit menu has **Create today's Spill post**, to post today's desk by hand. It is safe to run twice.
- The app setting **Day offset** is for testing only. Keep it at 0.

## How it was built

Devvit Web, with React and TypeScript on the client and a Hono server. Every game rule is a pure function in one file, `src/shared/engine.ts`, shared by the client (to animate the spill at once) and the server (to score it). The server checks and scores every layout itself, and a desk's answer never reaches a player who has not played it. Redis holds the attempts, the counts, the heatmap and the sign; the Devvit scheduler closes each day and posts the next.

The desks are checked offline by trying every layout: about 40,000 for the 7 by 7 desk and up to four million for the boardroom table. A desk is kept only if a perfect save exists, it is rare, doing nothing loses everything, and the napkins cannot simply box the cup in.

The desk is a small 3D scene built with three.js from rounded boxes, cylinders and spheres: no models, no textures. It loads only when the game opens. Phones without WebGL, or too slow for it, get the same desk as hand-drawn SVG. The feed card is SVG only. The music and every sound effect are synthesized with the Web Audio API. There are no outside services.

## Credits

Fredoka, by The Fredoka Project Authors, under the SIL Open Font License 1.1 (`src/client/fonts/OFL.txt`). three.js and React under the MIT License, and the Devvit client libraries under the BSD 3-Clause License: their notices are in `public/licenses.txt`, which ships with the app. The art, the desks, the music, the sounds and the words are original.
