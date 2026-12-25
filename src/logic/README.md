# src/logic

- `approvals.ts`: open for 24 hours, answered once; anything not clearly additive needs a second step. The server
  sends no such flag, so it is judged here and unknown tools count as destructive.
- `call.ts`: call states, and when the bot may ring (never 22:00 to 08:00).
- `voiceNote.ts`: hold to record, including letting go before the microphone is ready.
- `settings.ts`: everything off unless turned on.
- `chatStore.ts`: a changing reply redraws one row, at most once a frame.
- `jobs.ts`: the job shapes shared with the computer, signing, the pairing code, who does a message (a computer that is on,
  then the cloud), the model picker's rail.
- `signIn.ts`: one sign-in at a time, by PKCE. The browser's answer can arrive twice; the first one counts, and one that
  does not carry this try's `state` is ignored.
- `conversation.ts`: unpacks a conversation as the desktop packed it (with a limit) and keeps only what was said.
