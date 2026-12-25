# How the app looks

The desktop app's look, on a phone. Its `DESIGN.md` is the source; this lists what the phone adds.

- **The shards are the bot.** One drawing (`src/ui/Shards.tsx`) shows what it is doing, always with the same thing in
  words beside it. Resting: a closed sphere. Thinking: drifting apart and together. Writing: blades opening in turn.
  Waiting for you: a half-closed bud. Calling: held closed, light running round. They never look like speech on a call,
  because no audio is connected.
- They move at 30 frames a second, only on the screen in front, stop after 12 quiet seconds, and hold still for
  reduced motion.
- **Colour:** near-black and silver (`src/ui/palette.ts`). Yellow, red and green only for needs you, danger and done.
  Every text colour reads at 4.5:1 or better on every surface, by test.
- **Type:** Quicksand, one scale (`TYPE` in `src/ui/kit.tsx`), a family per weight. Monospace only for what will run.
- **Shape:** 24 on cards, 16 on buttons, round for icon buttons. Touch targets are 48 or more.
- **Allowing something risky is held, not tapped,** and takes the place of the button that led there. With a screen
  reader one deliberate press does it.
- From 700 wide the tabs move to the side and the content keeps to 680.
