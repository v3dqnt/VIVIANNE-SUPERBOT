# Vivianne Superbot

An assistant on your phone that remembers you, keeps an eye on things, and speaks up when something matters. It thinks,
hears, speaks and reads with [Sarvam](https://www.sarvam.ai). It works on its own, and it works with
[Vivianne](https://github.com/v3dqnt/Vivianne-Rust), our desktop coding agent: signed in to the same account, the two
share conversations and memory, and the assistant can hand coding work to your computer.

## When this was built

Made for the Sarvam Year-End Hackathon (25 to 30 December 2026). The first commit is the phone app as it stood after a
prototype built on 24 December, the evening before it opened. Everything in the commits after that was built during the
hackathon, except where a commit says it was ported: the rules for acting by itself (`src/bot`) come from Vivianne.
Vivianne and its service are older and are not part of this entry.

## What it does

- **Talks**: text, voice notes and calls. It answers in the language you use, or writes in the one you choose: English or
  any of the 22 scheduled languages of India. Eleven have a voice; for the others it speaks English, and Hindi for Urdu,
  and says so where you choose.
- **Remembers**: people, plans, tastes, and how they belong together. The memory is in your account, not on the phone.
  You can read it and take anything back. A forgotten fact does not return unless you say it again.
- **Acts by itself**: it watches what you ask it to, reminds you, rings you for what you want rung, and comes back with
  what it noticed. It has a daily limit, and it does not disturb you at night.
- **Asks in the chat**: a question is a message, and you answer it like one. It wants a yes only before something is
  deleted, paid for, said to somebody in your name, or done on the word of somebody else's text.
- **Needs you**: the conversations in the cloud and on your computers that finished their turn and wait for you.
- **Activity**: the week, day by day: what you talked about, what got done, and what is still to come.
- **Uses your apps**: mail, calendar, Slack and many more, through [Composio](https://composio.dev).
- **Shows what it means**: mails, events, pull requests, tasks and files as cards you can answer, archive, approve or merge from. What it writes to somebody is shown first, with Send, Revise and Cancel.
- **Finds places and the way there**, on a map from OpenStreetMap's data. It asks for your location only when you want something near you.
  What you look for goes to the map's servers (Photon and FOSSGIS), and for "near me" where you are, to about 100 metres. A way
  from where you are needs the exact start.
- **Searches the web** for weather, news, prices and whatever else changes, through [Tavily](https://tavily.com).
- **Works on your computer**: with a coding agent or model you already have there.

## Sarvam products used

| Product | For |
| --- | --- |
| Sarvam 105B | thinking and using tools |
| Token Factory models | the other models in the picker |
| Saaras v4 | voice notes and calls, in all 22 languages |
| Mayura and Sarvam-Translate | replies in the chosen language |
| Bulbul v4 | speaking, in eleven of them |
| Document AI (Vision) | reading photos and documents |

## Run it

```sh
npm install
npm test
npm run typecheck && npm run lint
npx expo run:android     # needs the Android SDK and a JDK
```

`.env.example` lists the two settings, and the app runs without either. The Sarvam key is typed into the app, under
Settings. Signed in, it is also kept, encrypted, in your account for your other devices. Other apps go through your
account, so there is no key to type for them.

## How it fits together

`src/core` is the assistant, with no React and no Expo in it. `src/phone` gives it a phone: a store, sound,
notifications and background time. `src/app` and `src/ui` draw it. `src/README.md` has the rest.

Every device signed in to your account is connected; there is no code to type. Each phone makes a signing key of its
own and puts the public half in your account. A message for your computer becomes a job signed with it, and the computer
refuses one that no phone of yours signed. You can remove a phone under Settings, Devices.

A conversation that began on a computer goes on there: the phone sends your next message to it, and the computer uses the
folder and the model the conversation already has.

## Good to know

- Whoever gets into your account, or runs the service, could add a phone of their own to it and give your computers work.
  Your computer still asks before it changes anything or runs a command.
- Your Sarvam key is kept in your account too, encrypted, so you type it once. Whoever runs the service could read it.
- The service can read what is synced through it: conversations and memory are not end-to-end encrypted.
- Memory needs the newest version of the Vivianne service. Until it runs there, what should be remembered waits on the
  phone and is sent later.
- Android decides when a closed app may look around, at most every 15 minutes. Reminders do not depend on that.
- A call takes turns: it listens until you stop, then answers. Tap to interrupt.
