# How the app looks

The desktop app's look, on a phone. Its `DESIGN.md` is the source; this lists what the phone adds.

- **The shards are the bot.** One drawing (`src/ui/Shards.tsx`): a hexagon of six equilateral triangles, each made of
  four smaller ones. They are always equilateral and the six sides always match; only their size and how much ink they
  take changes. Resting: whole, barely breathing. Thinking: a star in it opens and closes. Writing: light runs outward.
  Working: two lights go round. Waiting for you: the edge draws back and the middle glows. When it is doing something,
  words beside it say so. The app icon and the splash are the same drawing at rest.
- **Quiet.** A screen says what is there and what can be done, and no more. A switch or a row gets a second line only when
  its name does not say enough. Errors always say what went wrong and the way out, and what is being allowed is always
  shown whole.
- They move at 30 frames a second, only on the screen in front, stop after 12 quiet seconds, and hold still for
  reduced motion.
- **Colour:** near-black and silver (`src/ui/palette.ts`). Yellow, red and green only for needs you, danger and done.
  Every text colour reads at 4.5:1 or better on every surface, by test.
- **Type:** Quicksand, one scale (`TYPE` in `src/ui/kit.tsx`), a family per weight. Monospace only for what will run.
- **Shape:** 24 on cards, 16 on buttons, round for icon buttons. Touch targets are 48 or more.
- **Allowing something risky is held, not tapped,** and takes the place of the button that led there. With a screen
  reader one deliberate press does it.
- From 700 wide the tabs move to the side and the content keeps to 680.
