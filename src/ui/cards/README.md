# src/ui/cards

What apps gave, under a reply. The shapes and the buttons are decided in `logic/cards`; this only draws them.

- `Cards.tsx`: one card for each app and kind. `Thing.tsx`: one thing on it, short, and whole when pressed. `Deeds.tsx`: its buttons. `Chip.tsx`: a small button.
- `DraftCard.tsx`: what it wrote to somebody, before it goes: Send, Revise, Cancel.
- `StartCard.tsx`: coding work before it goes to a computer: the model, the mode and the thinking are the person's to pick. `Segments.tsx`: one of a few, all in sight.
- `PlaceCard.tsx`: which project and thread was meant, when the computer could not tell.
- `MapPicture.tsx`: a still map in the chat, drawn once (`snapshot.ts`), with the pins and the way laid over it. `LiveMap.tsx`: the one that moves, on its own screen. `ground.ts`: where the map comes from, and who is owed.
- The `.web.tsx` files stand in for the map in the browser build, which is only for looking at screens.
- `WorkCard.tsx`: the start card for a task that waits: what to offer first, and what Start and Not now do.
