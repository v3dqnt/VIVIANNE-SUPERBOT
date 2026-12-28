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
  Three muted hues say what a thing is, always as an icon on its faint wash (`Tile`): blue for work being done, violet for
  what it watches, remembers or reaches, teal for reminders and calls. Talk stays silver. Apps keep their own colours.
- **Type:** General Sans, one scale (`TYPE` in `src/ui/kit.tsx`), a family per weight. JetBrains Mono, bundled, only for
  code and what will run: a phone whose letters were changed has no fixed-width one of its own.
- **Shape:** 24 on cards, 16 on buttons, round for icon buttons. Touch targets are 48 or more.
- **Allowing something risky is held, not tapped,** and takes the place of the button that led there. With a screen
  reader one deliberate press does it.
- **The chat's top** is one line: the small shards, the name (it opens the conversations) with what the bot is doing under
  it, and New and Call together at the right. The large shards show only in an empty chat. Messages pass under a soft
  fade, not a line.
- **A reply** is drawn as what it is: headings, nested and ticked lists, tables that scroll sideways, code with a copy
  button, quotes, notes, sums, folded parts, footnotes. A file is a card, a picture is itself, and both open in the app.
- **What apps gave is a card** under the reply: the app's mark in the colour of the words, then the things, three at most
  before "Show all". One thing is open to read, several are there to choose from. Its buttons are small and equal; a tap
  is the person's yes, and what cannot be taken back is held. Once done, the card says so.
- **A draft looks like the letter it is,** with "Not sent yet" in yellow, everybody who gets it, and Send as the one light
  button. Anything else that would go out with it is listed under it.
- **A map in the chat is a picture** with light pins, so that the chat stays quick. Pressed, it opens as a map that moves.
- **A file fills its own screen** (`file.tsx`): the name, open elsewhere and save above, the content under. Slides keep
  their own colours. What cannot be drawn says so and offers the other app.
- **Settings start with the person:** banner, picture, name, email and bio. Then what the bot is, what it is connected to,
  what it may do, and last signing out, which asks first.
- **A switch** is a track that fills when on and a light knob that carries the tick, in both themes. It is never only a
  change of colour.
- **The tabs are a pill** that floats over the end of the page, with a smaller pill under the one that is open. From 700
  wide they move to the side and the content keeps to 680.
