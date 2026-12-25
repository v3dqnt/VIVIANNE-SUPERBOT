# Vivianne Superbot

The way to reach your Vivianne bot from a phone.

## When this was built

Made for the Sarvam Year-End Hackathon (25 to 30 December 2026). The first commit is the phone app as it stood after a
prototype built on 24 December, the evening before it opened. Everything in the commits after that was built during the
hackathon. The app works with [Vivianne](https://github.com/v3dqnt/Vivianne-Rust), our desktop coding agent, which is
older and is not part of this entry.

No Sarvam product is used yet. That comes next.

## What it is made of

Expo SDK 58 (React Native 0.88), expo-router, strict TypeScript
6.0 (SDK 58's template pins `~6.0.3`; TypeScript 7 is not what Expo supports yet), New Architecture and Hermes
(the SDK defaults, so `app.json` sets neither).

Signed in, the superbot works on your own computer (or your cloud machine when that is off): pick a model, attach files,
answer its questions, get the finished files back. Signed out, the bot is made-up data. The service parts this needs are
written and pushed but **not deployed**, and signing in is not live yet (below).

## Run it

```sh
npm install
npm start          # then open on the phone, see below
npm test           # logic tests
npm run typecheck
npm run lint
npx expo-doctor
npx expo export --platform android   # proves it bundles
npm run web        # quick look in a browser; sample data only
```

Copy `.env.example` to `.env` to set the service address. Restart after changing it.

## On a phone

- **Expo Go** (quickest): install Expo Go, sign in to the same Expo account in the app and with `npx expo login`
  (Expo now requires it), run `npm start` and scan the code. Expo Go runs one SDK version: it must be the one for
  SDK 58. It is not confirmed that the SDK 58 build is on Google Play, and Expo has said the store build moves to
  SDK 59 around early January 2027. If it does not match, use a development build.
- **Development build** (lasting, needed for push later): either a local build (`npx expo run:android`, which needs
  a complete Android SDK and JDK) or an EAS build (needs an Expo account and `expo-dev-client`).

No native build has been made yet. The Android name is `xyz.ninesi.vivianne`, which is hard to change after publishing.

## What is real and what is sample

| Area | Now |
| --- | --- |
| Chat, model picker, attachments, finished files | Real when signed in: jobs for your computer. The service, worker and cloud worker were run together on one machine with a stand-in model and a script as the phone; this app, as a browser build, then did a whole job against the real service and worker. It did the same in Expo Go on a Samsung phone with Android 16. Not yet as a build of its own, so signing in on a phone is untried. Replies arrive passage by passage, not word by word. Kept 7 days |
| Voice notes | Signed out only. Recorded to the phone's cache (Android may clear it), not sent anywhere. The chat is in memory, so after a restart the note is gone from it |
| Activity, approvals | Real when signed in: your jobs and what they ask. Sample otherwise |
| Calls | Screen and states only; no audio |
| Settings toggles | Kept on the phone; no server reads them |
| Sign-in | Written (system browser, PKCE). Tested against a mock only; not live, see below |
| Conversations from the computer | Read only. Run against a real service on this machine with the desktop's own sync code: new, changed on two computers, deleted, another account |
| Account, usage, sign-out | Run against a real service on this machine |
| Service health check | Written (`GET /v1/health`), shown when an address is set; run against a real service on this machine |

## Missing on the server

1. **Sign-in from a phone.** The change that accepts `vivianne://callback` is written in `cloud/hub` but not deployed,
   and the address must be listed as a redirect in Clerk's OAuth application. Clerk's documentation does not say whether
   it takes such an address; if it does not, the way round is an `https` page that hands back to the app.
2. The job calls (`/v1/jobs`, `/v1/workers`) and their migration (`0015_jobs.sql`): the tables are live and the calls
   pass their tests on Postgres, but the service that answers them is not deployed.
3. Voice note upload (and turning it into text).
4. Pausing the bot, and work it starts by itself.
5. Telling the phone at once: it asks every 2 seconds while a job runs, and every 30 otherwise.
6. Calls: signalling and audio.
7. Push notification registration.
8. Per-permission settings the server enforces.

## How the superbot works

1. On the computer: `viv work on`, then `viv work pair`. Type the code it shows in Settings, Your computer.
2. A message becomes a job. The phone signs its exact text with that code; the computer refuses anything else, so the
   service cannot make up work. Answers to questions are signed over the words that were on the screen.
3. The computer works in a folder of its own for the conversation (`~/.viv/superbot/jobs/<chat>`), with the attached files
   in `in/`. What it finishes in `out/` comes back and is checked against its SHA-256.
4. A computer that is on always comes first. The cloud machine (`viv work --cloud`) takes only what none that is on can do.
   Coding agents (Claude Code, Codex and the like) run only where they are installed and signed in. With nothing on, the
   message waits and the app says so.

Limits: 10 files and 20 MB each way per message. Whoever runs the service can read what is sent through it; they cannot
write orders or answers. Events and finished files from the computer are not signed. The design is
`docs/plans/phone-jobs.md` in the desktop's repository.

## How conversations reach the phone

The computer sends a conversation a few seconds after each reply, once `viv sync on` has been run there. The phone asks
for the list when a screen opens, when the app comes back, and every 30 seconds while it is looked at. It keeps opened
ones in memory only, and never writes one: that could overwrite the computer's. Whoever runs the service can read them.

## Also missing in the app

Notifications.

## Not checked

On a real Android phone: opening and saving finished files, the way back from the browser after signing in, the
hold-to-talk button and any real recording or playback (the browser showed the screen reader variant with the microphone
off; only the rules are tested, with a fake recorder), TalkBack, large text, reduced motion, switches, the new splash
screen and icon, touch feedback, and the smoothness of the shards.
