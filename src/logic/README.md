# src/logic

- `approvals.ts`: open for 24 hours, answered once; anything not clearly additive needs a second step. The server
  sends no such flag, so it is judged here and unknown tools count as destructive.
- `call.ts`: call states, and when the bot may ring unasked (never 22:00 to 08:00).
- `voiceNote.ts`: hold to record, including letting go before the microphone is ready.
- `ears.ts`: when somebody has stopped talking, from the loudness of the room.
- `language.ts`: which language a text is in, for the voice. `markdown.ts`: a reply as headings, lists, tables, code and links (`marked` reads it). Pictures are never loaded, and HTML stays text. `kept.ts`: reading back saved choices.
- `days.ts`: the last seven days, for Activity.
- `settings.ts`: the switches, all on at first. What needs a yes is decided elsewhere, not by a switch.
- `chatStore.ts`: a changing reply redraws one row, at most once a frame.
- `jobs.ts`: the job shapes shared with the computer, what is signed, who does a message (a computer that is on,
  then the cloud), the model picker's rail.
- `account.ts`: the steps of the account form (sign in, create, new password, codes), without its screen.
- `signIn.ts`: signing in through the browser, for a build without Clerk's key. One at a time, by PKCE. The browser's answer can arrive twice; the first one counts, and one that
  does not carry this try's `state` is ignored.
- `conversation.ts`: unpacks a conversation as the desktop packed it (with a limit) and keeps only what was said.
