# Cards

What an app gave, as something to look at and act on. Everything here is plain logic: no React, no network.

- `card.ts`: the one shape every card has, its limits, and which cards go under a reply. A card is checked when it is made and again when it is read back from the phone.
- `read.ts`: reads JSON that was cut off, dates in each way apps write them, and the words of a page of HTML.
- `kinds.ts`: which tool gives which kind of thing, and where each app keeps its title, its date and its ids. Slack's angle-bracket marks become words here.
- `deeds.ts`: the buttons. A call is made only from the ids on a card and what the person types, never from words of the model's.
- `drafts.ts`: what speaks to other people. It is always seen first, with every field that would go out. A body is read as a page only when the call says it is one, and then the page itself is listed too if it holds more than looks.
- `lean.ts`: what is asked for when the model left it out.
- `moments.ts`, `names.ts`: when something is, and what an app is called.
- `places.ts`: kinds of places, distances and lines on the map.

To add an app: a line in `LOOKS` (`kinds.ts`) if its kind is not found by the last one, the names of its fields there, its buttons in `deeds.ts`, and a line in `cards.test.ts` with an answer in its shape. The shapes come from each app's public API, and an answer that differs gives a plainer card or none.

Google's places are shown as a list that leads to Google Maps, and never on our map: its terms do not allow that. Our map is OpenStreetMap's.
