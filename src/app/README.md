# src/app

`_layout.tsx` is the root: it keeps the assistant awake while the app is open and follows tapped notifications.
`(tabs)/` holds the four tabs: chat, activity, Needs you and settings.

- `call.tsx`: talking, turn by turn. It stops when the app leaves the front.
- `model.tsx`: what the assistant answers with, and what does its coding work on a computer.
- `computer.tsx`: devices of the account, and connecting a computer.
- `apps.tsx`: other apps, through the account: connected, common, and a search over all.
- `memory.tsx`: what is known, and taking it back.
- `conversations.tsx`: every conversation of the account. One opens in the chat.
- `sign-in.tsx`: the Vivianne account form (`ui/AccountForm`), and `callback.tsx` for a build without Clerk's key, which signs in through the browser.
