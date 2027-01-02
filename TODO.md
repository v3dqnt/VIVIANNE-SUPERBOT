# TODO

The one checklist of unbuilt work for the phone app. It replaces `docs/agent-audit.md` and `docs/views.md`, which were
removed. Each item names what is missing and where it lives. Items already built were left out.

## 1. Verified gaps in the phone code

- [ ] Turn context does not say how a watch is doing: `keeping` in `src/core/turns.ts` (~line 131) writes only `eye on <id>: <why>`. Add the watch's last result, its last failure and its last finding.
- [ ] Result cards never show that a view was cut: `card.cut` is set in `src/logic/cards/card.ts` and `src/logic/cards/view.ts`, but `src/ui/cards/Cards.tsx` never reads it. Show "more than shown" on any cut card.
- [ ] Typed view blocks are not drawn: `timeline`, `metrics`, `details` and `media` (see `views` below) are mapped to card kinds in `Cards.tsx` but not drawn as their own blocks.
- [ ] Live view (`src/app/live.tsx`, `src/core/watching.ts`): `pause` and `resume` are optional in the source interface and no source implements them. The pause button in `src/app/(tabs)/activity.tsx` calls `bot.pause`, which is a different path; connect the live view's controls to the source or hide them.
- [ ] Live view: no source sets `screen`. The screen shows nothing until a source supplies a picture (an https address or a data URL).
- [ ] Live view: no Vercel Sandbox source. The module comment expects one: its `runs()` feeds the list, its screenshots feed `screen`, and its controls feed `pause`, `resume` and `stop`.
- [ ] Unused: `isPicture` in `src/core/files.ts` (line ~15). Use it in the file view or delete it.
- [ ] Unused: `isOf` in `src/logic/owes.ts` (line ~106). Use it or delete it.
- [ ] Not built: running several bots at once.
- [ ] Not built: "hire a bot" from a description.
- [ ] Not built: chat to a bot.

## 2. Watches: what they keep and how they run

- [ ] Keep a history of what watches found. Today only the last result per watch is held, to compare against (`src/core/unasked.ts`, `src/core/hands.ts`).
- [ ] Expose the findings to the model through a tool that reads them, as outside text (cleaned like other outside text).
- [ ] Run a watch with the same defaults it was tried with. A watch today runs without the defaults of the tool (`watch` in `src/core/hands.ts`), so it can look at something else.
- [ ] Two lookups of the same kind in one turn keep only the last card (`settle` in `src/logic/cards/card.ts`). Keep both.
- [ ] Mail lookups are capped at 5 with no bodies (`src/logic/cards/lean.ts`). Tell the model when an answer is partial.
- [ ] Watch pace: 5 minutes minimum (`src/bot/watch.ts`, kept equal to the Rust crate). Move the pace into `src/core`: every tick (1 minute) when a call is wanted, slower when quiet or failing. Remove `every_minutes` from the model's tool.
- [ ] Limits in `src/core/hands.ts` and `src/bot/pacing.ts`: 20 watches, 3 unasked messages a day, quiet hours 22:00 to 08:00. Let the person change the last two by saying so; keep a step ceiling, which bounds cost.
- [ ] Watch results compare only the first page. Ask for enough results and say when a page was full.
- [ ] The turn is not told which apps are connected. Add the list of connected apps to the turn context.
- [ ] Closed app: Android delays a watch 15 minutes or more. Only a push from the service fixes it.
- [ ] Open question before promising instant mail: Composio-managed sign-in may not poll Gmail more often than every 15 minutes. If so, push needs a Google sign-in of our own.
- [ ] Push triggers: decide after the question above.

## 3. Views: one way to show what any app gives

Current state: hand-written field paths for each kind (`src/logic/cards/kinds.ts`) and a card builder in
`src/logic/cards/view.ts`. A view is made of typed blocks: `list`, `details`, `table`, `metrics`, `timeline`, `media`, `map`.
Values are `text`, `number`, `money`, `date`, `person`, `status`, `progress` and `link`.

- [ ] Block types `timeline`, `metrics`, `details`, `media` and `map` are not drawn (see section 1). Build the drawing for each in `src/ui/cards/`.
- [ ] Value types: write each value by its type (money, date, person, status, progress, link) in the cards.
- [ ] Step 2 of the standard: build a view from the shape of the data when there is no adapter (a list of objects with the same keys is a list or table; one object is details; key names and values set the types).
- [ ] Step 3 of the standard: let the model name the paths for a view (for example "the amount is at `data.total.amount`"). The model never writes a value; code reads it from the result. Drop a mapping that finds nothing; keep one that works for that tool.
- [ ] Sizes: cap at 20 items, 30 rows and 8 columns, and say when a view was cut (section 1).
- [ ] Cards saved earlier must still open after the change.
- [ ] Apps with no adapter: an app needs no code to be shown once steps 2 and 3 exist. Add an adapter and buttons only where people act on an app often. Check Composio's catalogue before naming an app.
- [ ] Links in a view are `https` only; pictures are fetched only from allowed hosts (check the current code against this rule).
- [ ] Buttons come only from `deeds.ts`, never from a view or the model (check the current code against this rule).

## 4. Order of work (from the audit)

1. Watch status in the turn, and a tool that reads what watches found (as outside text), and a note when a result was cut.
2. Watches run with the same defaults they were tried with.
3. Keep both cards of two lookups; pace watches in `src/core`.
4. The view standard (section 3).
5. Push triggers, once the Gmail polling question in section 2 is answered.

Each step needs a test of what the model is given.

## 5. Notes

- Memory unreachable: already handled. `UNREACHED` is added to the turn prompt in `src/core/turns.ts` (~line 201). Not an item.
- Tests that read docs: `src/core/audit.test.ts` only names `docs/agent-audit.md` in a comment; it does not read the file.
