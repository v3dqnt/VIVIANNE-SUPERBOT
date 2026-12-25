# src/client

`types.ts` is the one interface. `sample.ts` is made-up data that follows the bot's rules. `hub.ts` uses the real
service for what it has (sign-in, account, conversations, usage, sign-out, health) and sample data for the rest; `live`
says which is which, and screens show a notice for the rest. `bot.ts` is the superbot: it signs and sends jobs, follows
them, answers their questions and fetches finished files.

Nothing here writes conversations: that could overwrite the
desktop's.
