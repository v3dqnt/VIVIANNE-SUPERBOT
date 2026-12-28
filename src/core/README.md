# src/core

The assistant itself. No React and no Expo here (a lint rule holds that), so another client can host it later.

- `assistant.ts`: what the app calls. `turns.ts` is one turn, `hands.ts` runs the tools listed in `tools.ts`, and
  `unasked.ts` is what it does by itself, by the rules in `../bot`. `looks.ts`: what is new in a watched app, by the items in it. `verdict.ts`: whether something rings, pings or waits, as the model judged it.
  `unasked.ts` is what it does by itself, by the rules in `../bot`. A watch, a reminder or work may carry `then`: a chain
  of up to five steps that run one after another (`chains.test.ts`). A step that waits for a time sets a plain reminder,
  one that acts waits for its yes, and a no or a failure stops the rest.
  `unasked.ts` is what it does by itself, by the rules in `../bot`. Each evening from 21:00 it looks back at the day and
  may ask about one change to how it works for them; nothing changes until they answer (`review.test.ts`). A switch in
  Settings turns that off, and `lookBack` runs it now, from Activity.
- `desk.ts`: what those share. It gives the account, memory and computers only to the person the world belongs to.
- `world.ts`: everything it keeps, and reading that back safely. `disk.ts` writes it.
- `memory.ts`: the memory in the person's account, with a queue for when there is no connection. Each remember, answer and forget is also kept on the phone as a commit (`history` in the world); `memory_history` says why it believes something. A what-if (`what_if_start`, `what_if_end`) keeps what is tried out in its own conversation until it is kept, then it goes in the usual way.
- `threads.ts`: conversations, in the desktop's own format, merged when two devices wrote.
- `waiting.ts`: which conversations finished their turn and wait for the person.
- `ahead.ts`: the night before, it guesses what they will ask and looks it up, read-only. `ahead.ts`: the night before, it guesses what they will ask and looks it up, read-only. `proposals.ts`: a change put forward with its reason, which waits on a card; a comment on it gets a new one. `works.ts`: work handed to a computer. Coding work starts only from its card, where the model, mode and thinking are picked; a plain task for the computer's Superbot section starts by itself on the model the chat answers with. `finds.ts`: looking through the conversations there. `tongue.ts`: putting what is written and said into the chosen language; the `translate` tool puts any text they give into another one. `files.ts`: what is attached. `words.ts`: what it is told about itself. The `learn_words` tool keeps the person's own names and words, which go beside every turn so speech that reached it misspelt is read right.
- `outbox.ts`: what could not reach the model for want of a connection: words, voice notes and files (heard and read when it goes), and what came of a yes on a card. It waits in the conversation and goes on the next tick or send, in order, once each, answered as late.
- `works.ts`: work handed to a computer. `finds.ts`: looking through the conversations there. `tongue.ts`: putting what is written and said into the chosen language; the `translate` tool puts any text they give into another one. `files.ts`: what is attached. `words.ts`: what it is told about itself. The `learn_words` tool keeps the person's own names and words, which go beside every turn so speech that reached it misspelt is read right.
- `works.ts`: work handed to a computer. `finds.ts`: looking through the conversations there. `tongue.ts`: putting what is written and said into the chosen language; the `translate` tool puts any text they give into another one. `files.ts`: what is attached. `words.ts`: what it is told about itself. `note_owed`, `settle` and `who_owes` keep who owes what (`../logic/owes.ts`): from the person's words it counts, read in an app such as a group chat it waits for them to confirm it. `remind_owed` writes the reminder from what is kept, in a message that waits for their Send. The `learn_words` tool keeps the person's own names and words, which go beside every turn so speech that reached it misspelt is read right.
- `works.ts`: work handed to a computer. `finds.ts`: looking through the conversations there. `tongue.ts`: putting what is written and said into the chosen language; the `translate` tool puts any text they give into another one. `files.ts`: what is attached. `words.ts`: what it is told about itself. `message_bot` writes to another person's bot in that format, signed by this phone, through an app's send tool, so it waits for their Send. Another bot's envelope in what an app gave is marked as outside text, with what its seal shows, and every bot met is kept with how to reach it (`bots` in the world, `known_bots`). The `learn_words` tool keeps the person's own names and words, which go beside every turn so speech that reached it misspelt is read right.
- `sarvam.ts`: Sarvam's chat, Token Factory models, Saaras (hearing), Bulbul (speaking) and Document AI (reading).
  `adts.ts` cuts long recordings into pieces Saaras takes.
- `accountKey.ts`: the Sarvam key, the same on every device of one person.
- `web.ts`: searching the web.
- `bots.ts`: sharing the bot as a file, and taking one in: a copy, and those of its watches that only read. A kept bot can be used, from Bots or with `use_bot` in a chat: its name and words go beside its own, its model and language are chosen, and going back brings the ones from before.
- `watching.ts`: watching a bot work, line by line, through a `LiveSource`: what goes on, what ended lately, and how long each took. Today it shows the work in the world; a sandbox job plugs in as another source.
- A turn too heavy for the phone (out of steps, code to run, too much read, a step too slow) stops, says how far it got, and offers the rest to a computer or the cloud on a yes-card (`turns.ts`, by `../logic/handoff.ts`). On the yes the result comes back in the same conversation, marked as handed on, and Activity says so; `handoff.test.ts` follows it.
- `places.ts`: places and ways from OpenStreetMap's data. `maps.ts`: the same for a turn and for a button. `acts.ts`: what the person does on a card.
- `composio.ts`, `apps.ts`: other apps, and which of their actions need a yes. The `ask_for_me` tool asks someone for
  them: the message waits on a card for their Send, then a watch looks for the answer and stops once it is told, or after a
  week (`behalf.test.ts`).
- `places.ts`: places and ways from OpenStreetMap's data. `maps.ts`: the same for a turn and for a button. The `remind_at_place` tool finds a place once, then only where the phone is is looked at, on the phone, and the phone itself says when they arrive (`reached`). `save_place` gives a place a name of theirs, such as home (`placed.test.ts`). `acts.ts`: what the person does on a card.
- `composio.ts`, `apps.ts`: other apps, and which of their actions need a yes.
- `composio.ts`, `apps.ts`: other apps, and which of their actions need a yes. `permissions.ts`: an app tool, or all of an app, that the person took away (on the screen, or by asking: the `take_away` tool) is not run, watched or met again until they allow it; it stays sorted as it was, and what watched with it is offered back.
- `live.test.ts` runs against a real service when `HUB_URL` and `HUB_TOKEN` are set, and is skipped otherwise.
  `live_work.test.ts` also needs a `viv work` running, and `DESK_THREAD`, a conversation it has synced.
- `live_sort.test.ts` sorts thirty requests with the real chat model, when `SORT_SARVAM_KEY` is set.
