# Superbot audit: memory, behaviour, watching

Read from the phone code on 27 December 2026. **Not audited:** how the service stores, extracts and ranks memory, and how
good real model answers are. Nothing here was measured with a real model.

## Why it answers poorly about apps and watches

1. It cannot say how a watch is doing. The turn gets `eye on <id>: <why>` and nothing else: no last look, no failure, no
   finding (`core/turns.ts`, `keeping`).
2. It keeps no history of what watches found. Only the last result per watch is held, to compare against.
3. App answers can be partial without the model knowing: a mail lookup is capped at 5 with no bodies (`logic/cards/lean.ts`).
4. A watch is run without those defaults, so it can look at something other than what was tried (`core/hands.ts`, `watch`).
5. Two lookups of the same kind in one turn keep only the last card (`logic/cards/card.ts`, `settle`).
6. When memory takes over 3.5 s the turn goes on without it and does not say so (`core/memory.ts`, `beside`).
7. The turn is not told which apps are connected.
8. Facts are drawn only from what the person says, never from what apps show (`core/turns.ts`, `learn`). That is a safety
   choice; a history of findings (2) answers most of the need without changing it.

## Limits on watching

| Limit | Where | Change |
| --- | --- | --- |
| At least 5 minutes between looks | `bot/watch.ts` (kept equal to the Rust crate) | Set the phone's pace in `core`: every tick (1 minute) when a call is wanted, slower when quiet or failing. Remove `every_minutes` from the model's tool |
| Closed app: 15 minutes or more | Android | Only a push from the service fixes it |
| 20 watches, 3 unasked messages a day, quiet 22:00 to 08:00 | `core/hands.ts`, `bot/pacing.ts` | Let the person change the last two by saying so; keep a step ceiling, which is what bounds cost |
| Only the first page of a result is compared | the watch's arguments | Ask for enough, and say when a page was full |

**Open before promising instant mail:** Composio-managed sign-in may not poll Gmail more often than every 15 minutes. If
so, push needs a Google sign-in of our own.

## Order of work

1. Watch status in the turn, a tool that reads what watches found (as outside text), and a note when a result was cut.
2. Watch with the same defaults it was tried with; tell the model when memory could not be reached.
3. Keep both cards of two lookups; pace watches in `core`.
4. The view standard (`views.md`).
5. Push triggers, after the question above.

Each step needs a test of what the model is given.
