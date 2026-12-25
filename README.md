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

- **Talks**: text, voice notes and calls. It answers in the language you use.
- **Remembers**: people, plans, tastes, and how they belong together. The memory is in your account, not on the phone.
  You can read it and take anything back. A forgotten fact does not return unless you say it again.
- **Acts by itself**: it watches what you ask it to, reminds you, rings you for what you want rung, and comes back with
  what it noticed. It has a daily limit, and it does not disturb you at night.
- **Asks in the chat**: a question is a message, and you answer it like one. It wants a yes only before something is
  deleted, paid for, or done on the word of somebody else's text.
- **Needs you**: the conversations in the cloud and on your computers that finished their turn and wait for you.
- **Activity**: the week, day by day: what you talked about, what got done, and what is still to come.
- **Uses your apps**: mail, calendar, Slack and many more, through [Composio](https://composio.dev).
- **Works on your computer**: with a coding agent or model you already have there.

## Sarvam products used

| Product | For |
| --- | --- |
| Sarvam 105B | thinking and using tools |
| Token Factory models | the other models in the picker |
| Saaras v4 | voice notes and calls |
| Bulbul v4 | speaking |
| Document AI (Vision) | reading photos and documents |

## Run it

```sh
npm install
npm test
npm run typecheck && npm run lint
npx expo run:android     # needs the Android SDK and a JDK
```

`.env.example` lists the two settings, and the app runs without either. The Sarvam and Composio keys are typed into the
app, under Settings. They stay in the phone's secure store and go only to Sarvam and Composio.

## How it fits together

`src/core` is the assistant, with no React and no Expo in it. `src/phone` gives it a phone: a store, sound,
notifications and background time. `src/app` and `src/ui` draw it. `src/README.md` has the rest.

A message for your computer becomes a job signed with the code you typed when you connected it. The computer refuses
anything else, so the service cannot make up work.

## Good to know

- The service can read what is synced through it: conversations and memory are not end-to-end encrypted.
- Memory needs the newest version of the Vivianne service. Until it runs there, what should be remembered waits on the
  phone and is sent later.
- Android decides when a closed app may look around, at most every 15 minutes. Reminders do not depend on that.
- A call takes turns: it listens until you stop, then answers. Tap to interrupt.
