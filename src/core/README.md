# src/core

The assistant itself. No React and no Expo here (a lint rule holds that), so another client can host it later.

- `assistant.ts`: what the app calls. `turns.ts` is one turn, `hands.ts` runs the tools listed in `tools.ts`, and
  `unasked.ts` is what it does by itself, by the rules in `../bot`.
- `desk.ts`: what those share. It gives the account, memory and computers only to the person the world belongs to.
- `world.ts`: everything it keeps, and reading that back safely. `disk.ts` writes it.
- `memory.ts`: the memory in the person's account, with a queue for when there is no connection.
- `threads.ts`: conversations, in the desktop's own format, merged when two devices wrote.
- `waiting.ts`: which conversations finished their turn and wait for the person.
- `works.ts`: work handed to a computer. `finds.ts`: looking through the conversations there. `tongue.ts`: putting what is written and said into the chosen language; the `translate` tool puts any text they give into another one. `files.ts`: what is attached. `words.ts`: what it is told about itself. The `learn_words` tool keeps the person's own names and words, which go beside every turn so speech that reached it misspelt is read right.
- `sarvam.ts`: Sarvam's chat, Token Factory models, Saaras (hearing), Bulbul (speaking) and Document AI (reading).
  `adts.ts` cuts long recordings into pieces Saaras takes.
- `accountKey.ts`: the Sarvam key, the same on every device of one person.
- `web.ts`: searching the web.
- A turn too heavy for the phone (out of steps, code to run, too much read, a step too slow) stops, says how far it got, and offers the rest to a computer or the cloud on a yes-card (`turns.ts`, by `../logic/handoff.ts`). On the yes the result comes back in the same conversation, marked as handed on, and Activity says so; `handoff.test.ts` follows it.
- `places.ts`: places and ways from OpenStreetMap's data. `maps.ts`: the same for a turn and for a button. `acts.ts`: what the person does on a card.
- `composio.ts`, `apps.ts`: other apps, and which of their actions need a yes.
- `live.test.ts` runs against a real service when `HUB_URL` and `HUB_TOKEN` are set, and is skipped otherwise.
  `live_work.test.ts` also needs a `viv work` running, and `DESK_THREAD`, a conversation it has synced.
