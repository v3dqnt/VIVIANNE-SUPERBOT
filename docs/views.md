# Views: one way to show what any app gives

Today each kind of app result has hand-written field paths (`logic/cards/kinds.ts`). An app outside that list mostly shows
nothing. A view is made of typed blocks instead, so any result can be shown.

## Blocks and values

| Block | Holds |
| --- | --- |
| `list` | things, each with a title and a few values |
| `details` | label and value pairs for one thing |
| `table` | columns and rows |
| `metrics` | a few large numbers, each with a change |
| `timeline` | moments in order |
| `media` | pictures, video and audio with their titles |
| `map` | places and a way between them |

Values: `text`, `number`, `money`, `date`, `person`, `status`, `progress`, `link`. The type decides how it is written.

## How a result becomes a view

1. A hand-written adapter, where there is one. Today's cards stay.
2. Else by the shape of the data: a list of objects with the same keys is a list or table; a single object is details;
   key names and values give the types.
3. Else the model names the paths ("the amount is at `data.total.amount`"). It never writes a value: code reads each one
   from the result. A mapping that finds nothing is dropped, and one that works is kept for that tool.

## Rules that do not bend

- Values come only from the result. Words from outside stay outside text and are cleaned (`clean`).
- Buttons come only from `deeds.ts`, never from a view or the model.
- Links are `https` only. Pictures are fetched only from the allowed hosts.
- Sizes are capped (20 items, 30 rows, 8 columns), and a cut view says it was cut.
- Cards saved earlier still open.

## More apps

An app needs no code to be shown, by steps 2 and 3. An adapter and buttons are added where people act on it often. Only
apps Composio offers can be added, so check its catalogue before naming one.
