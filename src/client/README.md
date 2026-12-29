# src/client

`types.ts` holds the shapes. `hub.ts` talks to the Vivianne service: sign-in, account, usage, health, and one renewal
when a token has run out. `bot.ts` signs and sends jobs to a computer, follows them, answers what they ask and fetches
finished files. Memory and conversations are in `../core`, on top of the same calls.
- `wake.ts`: listens on the realtime channel, in front and signed in only, for the signal that a job changed, so `bot.ts` asks at once. Polling goes on without it.
