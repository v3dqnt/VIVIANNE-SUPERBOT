# src/app

`_layout.tsx` is the root: it keeps the assistant awake while the app is open and follows tapped notifications.
`(tabs)/` holds the four tabs: chat, activity, Needs you and settings.

- `call.tsx`: talking, turn by turn, with the microphone off while muted. It stops when the app leaves the front.
- `model.tsx`: what the assistant answers with, and what does its coding work on a computer. With `task` it picks for one waiting task only.
- `computer.tsx`: devices of the account, and connecting a computer. One that is off stays listed, with when it was last seen.
- `apps.tsx`: other apps, through the account: connected, common, and a search over all.
- `memory.tsx`: what is known, and taking it back.
- `chains.tsx`: steps that run one after another, from Activity: what each waits for, and stopping one.
- `asked.tsx`: what it asked others for you, from Activity: what waits for your Send or the answer, and what came back.
- `permissions.tsx`: each app tool it has met, by app: runs by itself or asks first, taken away and allowed again with one tap, a switch for all of an app, and watches stopped by it offered back.
- `memory.tsx`: what is known, taking it back, and the what-ifs that are open, to keep or let go.
- `history.tsx`: every change to memory made from this phone, with what they said that made it; a fact can be taken back there.
- `owes.tsx`: who owes whom: what is left between each two, what was read in a chat and waits to be confirmed, paid back (and undone), and Remind, which writes a message they see before it goes.
- `bots.tsx`: other people's bots met so far, and whether they sign. `bot.tsx`: one of them: what was said, what each seal showed, and asking it something through the chat.
- `file.tsx`: a file from the chat, drawn by `ui/viewer`.
- `map.tsx`: the places of one card, on a map that moves.
- `places.tsx`: reminders that wait for a place, the places they named (home, work), and letting the phone tell arrivals while closed. `pick-place.tsx`: naming a place by pressing on a map.
- `language.tsx`: the language it writes and speaks, and which have no voice yet.
- `conversations.tsx`: every conversation of the account. One opens in the chat.
- `share-bot.tsx`: Bots. Which bot it speaks as, with Back to Superbot; the kept bots, to use, share, rename or forget; the bot as a file, through the share sheet; and a pasted one compared with it before it is kept.
- `live.tsx`: Work. What is being worked on now and what ended lately; one run as it goes, line by line with times, following the end, with its screen, the controls its source has, how it ended, and the conversation one press away. Opened from Activity and from the eye beside a reply that is working.
- `sign-in.tsx`: the Vivianne account form (`ui/AccountForm`), and `callback.tsx` for a build without Clerk's key, which signs in through the browser.
