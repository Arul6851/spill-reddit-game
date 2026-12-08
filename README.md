# Spill

The cat knocked the cup over. You have four napkins.

Spill is a daily puzzle that lives in a Reddit post. Everyone in the subreddit gets the same three desks each day, each longer than the last. Drop your napkins, let the coffee run, and see what you saved. Then move them and spill again: you have six spills to find the layout that saves everything.

## How to play

1. Look at the desk from above: a puddle of coffee, some books, a laptop, a phone, a notebook and a cookie.
2. Tap empty tiles to drop your four napkins (five on the bigger desks). Tap a napkin to pick it up again.
3. Press **Let it spill**. The coffee spreads one tile per step, up, down, left and right. It can't cross napkins or books.
4. Anything the coffee touches is lost. The laptop is worth 5, the phone 3, the notebook 2 and the cookie 1. Save all 11 for a spotless desk.
5. Not spotless? You saw where the coffee got through. Move your napkins and spill again. You get six spills per desk.

Your first spill is the one that counts for the subreddit's laptop and for your streak. The spill that leaves the desk spotless is your result: fewer is better, and the time it took settles ties. Once a desk is spotless, or the six spills are gone, you can practise as often as you like. Logged-out visitors can practise too.

## Three desks a day

Each daily post holds three desks. A desk opens when you have played the one before it. The game opens on a title screen: the cat's spill, the three desks as small tiles with a tick for each spotless one, and one button. **Play** goes straight to the next desk. Once all three are done, the post opens on your results instead: how each desk went, your title and streak, the subreddit's sign, and a button for more desks (the ones players made and the last week of daily posts). The house at the top of every desk goes back.

| Desk | Size | Napkins | Coffee spreads |
|---|---|---|---|
| Your desk | 7 by 7 | 4 | 6 steps |
| The big desk | 7 by 9 | 5 | 9 steps |
| The boardroom table | 7 by 11 | 5 | 11 steps |

A perfect day is three spotless desks in three spills. On the long desks five napkins can be placed in one to six million ways, and between 2 and 756 of them save everything.

## Every day

- A new post goes up at 00:05 UTC with three new desks. There are 36 checked desks of each size, easiest first. Every one has a layout that saves everything, and that layout is rare. The desks have only a few books, so the napkins do the work. On most 7 by 7 desks no wall of napkins saves everything: they have to send the coffee the long way round so it runs out of steps just in time.
- Some days the cat has a trick: two cups at once, or a second cup that tips over at step 3.
- Old posts keep their own desk, so a missed day can still be played.

## The laptop the subreddit shares

The sign reads **Days since the cat got the laptop**. When a day closes, Spill looks at everyone who played that day's desk:

- if at least half of them saved the laptop, the count goes up by one;
- if not, the cat got it and the count goes back to 0;
- with fewer than 3 players, the sign stays where it is.

The app posts how the day went under that day's pinned results comment.

## After you play

After each spill a short card shows what you saved, your squares so far, how many spills are left, and how your layout compares with every possible one.

When a desk is spotless or your six spills are used, the verdict is stamped across the desk, **Spotless** or **Cat wins**, and the card shows:

- How many spills it took, with a row of four squares for each spill under the laptop, phone, notebook and cookie: filled for each thing that stayed dry.
- Where you placed among the players who have finished the desk: fewer spills first, then less time from your first spill to the one that left it spotless. Your time is on the card.
- How rare a perfect save is, for example `1 of 24 perfect saves`, or the most any of your spills saved.
- The subreddit's laptop sign, your title with a bar towards the next promotion, and beside it your streak of daily desks.
- **Everyone's napkins**: the desk tinted by how often the subreddit used each tile on its first spill.
- **Perfect save**: one layout that saves everything, replayed.
- **Share in comments**: posts your result and its squares from your account as a reply under the pinned results comment. It never says where your napkins went.
- **Next**: the day's next desk, or **Home** after the last one.
- **More desks**: the desks players have made and the daily posts of the last week, each with how many have played it.

None of the hints (where everyone put napkins, the perfect save) is shown while you still have spills left.

## Your career

Every daily desk earns a point for playing it and up to six more for leaving it spotless: six on the first spill, one on the sixth. Points earn promotions up the office ladder, from unpaid intern to chief napkin officer. Tap your title on a result card or on your results to see the whole ladder and your record. Your title and your streak of daily desks show as your flair in the subreddit, for example `Napkin associate, 4-day streak`.

## Sound

The game has music and sound effects: the cat, the cup, each step of the spill, and the cat's opinion of your result. The speaker button in the corner turns them off and on, and your choice is remembered. Every sound is made in the browser as the game runs. There are no audio files.

## Make a desk

After you play, you can make a desk of your own: place the cup, the books and the four things. It is a 7 by 7 desk with four napkins. Before you can post it, Spill tries every way to place them. The coffee has to reach everything when no napkins are down, and some way of placing the four napkins has to save everything, so every desk can be left spotless. One desk per player per day. It goes up as its own post, `Spill: u/you's desk`, and plays like the daily desk.

## For moderators

- Installing the app posts today's desk straight away, then a new one every day.
- The subreddit menu has **Create today's Spill post**, to post today's desk by hand. It is safe to run twice.
- The app setting **Day offset** is for testing only. Keep it at 0.

## How it was built

Devvit Web, with React and TypeScript on the client and a Hono server. Every game rule is a pure function in one file, `src/shared/engine.ts`, shared by the client (to animate the spill at once) and the server (to score it). The server checks and scores every layout itself, and a desk's answer never reaches a player who has not played it. Redis holds the attempts, the counts, the heatmap and the sign; the Devvit scheduler closes each day and posts the next.

The desks are checked offline by trying every layout: 41,000 to 74,000 for the 7 by 7 desk and up to six million for the boardroom table. A desk is kept only if a perfect save exists, it is rare, doing nothing loses everything, and the napkins cannot simply box the cup in.

The desk is a small 3D scene built with three.js from rounded boxes, cylinders and spheres: no models, no textures. It loads only when the game opens. Phones without WebGL, or too slow for it, get the same desk as hand-drawn SVG. The feed card is SVG only. The music and every sound effect are synthesized with the Web Audio API. There are no outside services.

## Credits

Fredoka, by The Fredoka Project Authors, under the SIL Open Font License 1.1 (`src/client/fonts/OFL.txt`). three.js and React under the MIT License, and the Devvit client libraries under the BSD 3-Clause License: their notices are in `public/licenses.txt`, which ships with the app. The art, the desks, the music, the sounds and the words are original.
