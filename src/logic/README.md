# src/logic

- `approvals.ts`: open for 24 hours, answered once; anything not clearly additive needs a second step. The server
  sends no such flag, so it is judged here and unknown tools count as destructive.
- `call.ts`: call states, and when the bot may ring unasked (never 22:00 to 08:00).
- `voiceNote.ts`: hold to record, including letting go before the microphone is ready.
- `ears.ts`: when somebody has stopped talking, from the loudness of the room.
- `language.ts`: English and the 22 scheduled languages and what Sarvam covers in each, which language a text is in, which way it runs, and when it has to be translated before it is said. `reply.ts`: a Markdown reply translated with its shape kept.
- `markdown.ts`: a reply as blocks (`marked` reads it): headings, lists, tables, code, notices, footnotes, formulas (`math.ts`), folds. A picture is only its address, never loaded by itself, and HTML stays text but for the few tags that say how words look. `code.ts`: what stands out in code.
- `documents/`: what is inside a file.
- `cards/`: what an app gave, as something to look at and act on.
- `kept.ts`: reading back saved choices.
- `days.ts`: the last seven days, for Activity. `record.ts`: how it has done in them, as one line.
- `chains.ts`: steps that run one after another once something comes: at most five, what each waits for, and stopping one with what sets it off.
- `asks.ts`: what it asked someone for them: which card its message waits on, when it is answered or ends, and in a few words where it stands.
- `history.ts`: every change to memory made from this phone, as a commit with the line of theirs that made it, and blame: which changes touched a fact, newest first.
- `owes.ts`: who owes whom, in paise or cents so sums are exact; opposite debts cancel, different money is never added together, what waits to be checked does not count, and a reminder says what is left.
- `envelope.ts`: the open `superbot/1` format for one bot's message to another: a block of plain lines with one line of JSON, read strictly (unknown parts dropped, sizes cut) and never taken as instructions. A seal is the sending phone's key and its ed25519 signature. `pals.ts`: the bots met, by their key when they sign, with what was said and how to reach them.
- `repeat.ts`: reminders that come again each day or each weekday, and their next time.
- `settings.ts`: the switches, all on at first, the evening look back among them. What needs a yes is decided elsewhere, not by a switch.
- `geofence.ts`: reminders for a place: how near counts as there, that reaching it counts once until they have left, what the phone itself watches, and names such as home.
- `settings.ts`: the switches, all on at first. What needs a yes is decided elsewhere, not by a switch.
- `permissions.ts`: the app tools met so far, by app, as the Permissions screen shows them, and whether one is taken away by itself or with all of its app.
- `chatStore.ts`: a changing reply redraws one row, at most once a frame.
- `start.ts`: which computer can take coding work, and what can be picked for it.
- `devices.ts`: the account's devices as last heard of, so that one that is off stays listed. A good answer replaces the list; it is one person's, and goes at sign-out.
- `jobs.ts`: the job shapes shared with the computer, what is signed, who does a message (a computer that is on,
  then the cloud), the model picker's rail.
- `account.ts`: the steps of the account form (sign in, create, new password, codes), without its screen.
- `signIn.ts`: signing in through the browser, for a build without Clerk's key. One at a time, by PKCE. The browser's answer can arrive twice; the first one counts, and one that
  does not carry this try's `state` is ignored.
- `conversation.ts`: unpacks a conversation as the desktop packed it (with a limit) and keeps only what was said.
- `dna.ts`: a bot as one file to share (its tools, limits and watches, nothing of the person), read back strictly, and two bots compared in plain words.
- `handoff.ts`: when a turn is too heavy for the phone, and the task that lets a cloud machine finish it, within a cap.
