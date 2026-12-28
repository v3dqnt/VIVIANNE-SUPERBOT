# src/app

`_layout.tsx` is the root: it keeps the assistant awake while the app is open and follows tapped notifications.
`(tabs)/` holds the four tabs: chat, activity, Needs you and settings.

- `call.tsx`: talking, turn by turn, with the microphone off while muted. It stops when the app leaves the front.
- `model.tsx`: what the assistant answers with, and what does its coding work on a computer.
- `computer.tsx`: devices of the account, and connecting a computer. One that is off stays listed, with when it was last seen.
- `apps.tsx`: other apps, through the account: connected, common, and a search over all.
- `memory.tsx`: what is known, and taking it back.
- `file.tsx`: a file from the chat, drawn by `ui/viewer`.
- `map.tsx`: the places of one card, on a map that moves.
- `language.tsx`: the language it writes and speaks, and which have no voice yet.
- `conversations.tsx`: every conversation of the account. One opens in the chat.
- `share-bot.tsx`: Bots. Which bot it speaks as, with Back to Superbot; the kept bots, to use, share, rename or forget; the bot as a file, through the share sheet; and a pasted one compared with it before it is kept.
- `sign-in.tsx`: the Vivianne account form (`ui/AccountForm`), and `callback.tsx` for a build without Clerk's key, which signs in through the browser.
