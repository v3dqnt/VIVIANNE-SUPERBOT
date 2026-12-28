<p align="center">
  <img src="assets/icon.png" width="112" alt="Vivianne Superbot">
</p>

<h1 align="center">Vivianne Superbot</h1>

<p align="center">
  An assistant on your phone that remembers you, keeps an eye on things, and speaks up when something matters.<br>
  It thinks, hears, speaks and reads with <a href="https://www.sarvam.ai">Sarvam</a>.
</p>

<p align="center">
  <a href="https://www.ninesi.xyz/superbot"><b>Website</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/v3dqnt/VIVIANNE-SUPERBOT/releases/download/v1.0.0-checkpoint.1/vivianne-superbot-1.0.0.apk"><b>Download the APK</b></a> &nbsp;·&nbsp;
  <a href="#install"><b>Install</b></a> &nbsp;·&nbsp;
  <a href="#try-it"><b>Try it</b></a> &nbsp;·&nbsp;
  <a href="#what-it-does"><b>Features</b></a> &nbsp;·&nbsp;
  <a href="#how-it-fits-together"><b>How it works</b></a> &nbsp;·&nbsp;
  <a href="#good-to-know"><b>Limits</b></a>
</p>

It works on its own, and it works with [Vivianne](https://github.com/v3dqnt/Vivianne-Rust), our desktop coding agent:
signed in to the same account, the two share conversations and memory, and the assistant can hand work to your computer.

## Sarvam Year-End Hackathon

**Suggested track for this entry — Stop Procrastinating.** Everyday tasks start with a message, a document, or a calendar event. It is easy to read it and forget to follow through. Superbot lets you ask in your own language, keep the task in view with a reminder or watch, and review what the assistant proposes to do next.

This repository is the public submission code for the phone app. The [hackathon page](https://www.sarvam.ai/year-end-hackathon) describes the tracks and judging criteria.

## When this was built

Made for the Sarvam Year-End Hackathon (25 to 30 December 2026). The first commit is the phone app as it stood after a
prototype built on 24 December, the evening before it opened. Everything in the commits after that was built during the
hackathon, except where a commit says it was ported: the rules for acting by itself (`src/bot`) come from Vivianne.
Vivianne and its service are older and are not part of this entry.

## Install

The test build is for Android phones with a 64-bit ARM processor. It is an earlier build: some of what is described below
is only in the source for now ([run it from source](#run-it-from-source)).

1. Open this page on your phone and tap [**Download the APK**](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/releases/download/v1.0.0-checkpoint.1/vivianne-superbot-1.0.0.apk).
2. Open the file. Android asks you to allow installs from your browser, and may warn that the app is not from the Play Store.
3. Sign in.
4. Open <kbd>Settings</kbd> → <kbd>Sarvam key</kbd> and paste your key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai).

## Try it

1. **Ask in your language.** Open Chat. Choose Marathi as the reply language, then send a text or voice note asking for a short checklist for tomorrow. With a voice note, Saaras transcribes your request. Sarvam 105B produces the answer, with translation or spoken output where needed.
2. **Read a document.** Attach a photo of a sample agenda and ask for its action items. Sarvam Document AI reads the page so Superbot can answer from it. Try this from source if the checkpoint APK does not offer the same attachment flow.
3. **Follow through.** Ask for a reminder five minutes from now. Allow Android notifications and check Activity for the scheduled item. To try a watch, connect an app in <kbd>Settings</kbd> → <kbd>Apps</kbd> first.
4. **Optional desktop handoff.** Run Vivianne on your computer under the same account. Ask for a coding task, select the computer and confirm the job before it starts. Check <kbd>Needs you</kbd> when it finishes.

## What it does

Open a heading to read more.

<details>
<summary><b>Talks</b>: text, voice notes and calls, in Indian languages</summary>

- Type, hold to record a voice note, or call it. A call takes turns: it listens until you stop, then answers. Tap to interrupt, or mute.
- It answers in the language you use, or writes in the one you choose: English or any of the 22 scheduled languages of India.
- Eleven of them have a voice. For the others it speaks English, and Hindi for Urdu, and says so where you choose.
- Ask it to translate any text into English or one of the 22 languages.
- It keeps your own names and words, so one it heard misspelt is still read right.
- Attach photos and documents and ask about them.

Try: <kbd>Reply in Marathi from now on</kbd>
</details>

<details>
<summary><b>Remembers</b>: people, plans, tastes, and how they belong together</summary>

- It follows relations, such as your sister's husband's birthday, and can answer as things stood on an earlier date.
- The memory is in your account, not only on the phone, so your other devices share it.
- You can read it under <kbd>Settings</kbd> → <kbd>Memory</kbd> and take anything back. A forgotten fact does not return unless you say it again.

Try: <kbd>My sister Priya moved to Pune in March</kbd>
</details>

<details>
<summary><b>Acts by itself</b>: watches, reminders and calls</summary>

- Ask it to keep an eye on something in an app. It looks again and again and tells you about new items.
- Each find rings, pings or stays quiet. Ask to be called about something and it rings you about it at any hour.
  Say what should or should not ring you and it keeps your rule.
- Reminders ring on time even when the app is closed, once, every day or every weekday. Ask to be called and it calls
  you then, and says it.
- Unasked, it rings only for what cannot wait, never between 22:00 and 08:00, and it has a daily limit of steps.
- <kbd>Activity</kbd> shows what it did and how the last 7 days went, and a button there pauses all of it.

Try: <kbd>Call me if a mail from my landlord arrives</kbd>

While the app is closed, Android decides when it may look, at most every 15 minutes.
</details>

<details>
<summary><b>Suggests changes and gets ahead</b></summary>

- It can suggest a change in your apps, such as moving an event, with its reason, on a card. Nothing runs before your yes.
- <kbd>Comment</kbd> on a card (<kbd>Revise</kbd> on a draft) and it comes back changed, on a new card. The old one can
  no longer be approved.
- At night it guesses up to three things you may ask tomorrow and looks them up, reading only. What would change
  something waits as a card. Nothing rings; the morning's note says what is ready.
- This happens only if the phone lets the app run between 22:00 and 08:00, and it takes at most 10 of the day's steps.

Try: <kbd>Look at my week and suggest what to move</kbd>
</details>

<details>
<summary><b>Uses your apps</b>: mail, calendar, Slack, GitHub and many more</summary>

- Connected through [Composio](https://composio.dev) under <kbd>Settings</kbd> → <kbd>Apps</kbd>.
- Mails, events, pull requests, tasks and files come back as cards you can answer, archive, approve or merge from.
- What it writes to somebody is shown first, with <kbd>Send</kbd>, <kbd>Revise</kbd> and <kbd>Cancel</kbd>.

Try: <kbd>What did I miss in my mail today?</kbd>
</details>

<details>
<summary><b>Works on your computer</b>: hands coding and longer tasks to Vivianne</summary>

- Coding work waits on a card where you pick the model, the mode and how hard to think. Nothing starts until you confirm.
- It finds the project and the conversation it belongs to, and asks when it is not sure.
- Longer tasks, such as documents or research, run in the computer's Superbot section and the files come back to the chat.
- <kbd>Needs you</kbd> lists the conversations that finished their turn and wait for you.
- If the computer a conversation lived on is gone, you can start it anew on one that is on.
- This needs the Vivianne desktop app, signed in to the same account and running. It is not part of this download.

Try: <kbd>Fix the failing test in my website project</kbd>
</details>

<details>
<summary><b>Finds places and the way there</b>, and searches the web</summary>

- Places and directions on a map from OpenStreetMap's data, to walk, cycle or drive. Not buses or trains.
- Web search for weather, news, prices and whatever else changes, through [Tavily](https://tavily.com).
- Your location is asked for only when you want something near you. What you look for goes to the map's servers
  (Photon and FOSSGIS), and for "near me" where you are, to about 100 metres. A way from where you are needs the exact start.

Try: <kbd>Pharmacy near me</kbd>
</details>

<details>
<summary><b>Asks before it matters</b></summary>

- A question is a message, and you answer it like one.
- It wants a yes before something is deleted, paid for, said to somebody in your name, or done on the word of
  somebody else's text, such as an email.
- Allowing something risky is held, not tapped.
- Under <kbd>Settings</kbd> you can turn off acting by itself, notifications, calls, the microphone, or approving from this phone.
</details>

## Sarvam products used

| Product | Where it runs in Superbot |
| --- | --- |
| Sarvam 105B | The default chat model. Interprets requests, chooses tools and answers from their results. |
| Token Factory | Alternative models in the picker use the same chat integration. |
| Saaras v4 | Turns voice notes and call input into text. |
| Mayura and Sarvam Translate | Translate replies into the selected language. The app chooses a model based on the source and target. |
| Bulbul v4 Flash and v3 | Read replies aloud and speak during calls. |
| Document AI (Vision) | Extracts text from a document or photo for the assistant to read. |

See the [Sarvam API client](src/core/sarvam.ts) and the [language and voice mapping](src/logic/language.ts). The input and written reply paths cover English and all 22 scheduled languages of India. Speech output is available in English and ten Indian languages. For the others, Superbot uses Hindi for Urdu and English for the remaining languages.

## Run it from source

Install Node.js and npm, JDK 17, and Android Studio with Android SDK Platform 37 and platform-tools. Start an Android emulator or connect an Android phone with USB debugging enabled. Check that `adb devices` lists it. See the [Expo Android setup guide](https://docs.expo.dev/get-started/set-up-your-environment/?buildEnv=local&device=simulated&mode=development-build&platform=android).

```sh
git clone https://github.com/v3dqnt/VIVIANNE-SUPERBOT.git
cd VIVIANNE-SUPERBOT
npm ci
npm run android
```

Open the installed app and add your Sarvam key under <kbd>Settings</kbd> → <kbd>Sarvam key</kbd>. Sign in for cloud memory, connected apps, conversation sync and desktop handoff.

The bundled configuration uses the hosted Vivianne service and browser sign-in. For a custom service or native Clerk sign-in, copy [`.env.example`](.env.example) to `.env.local` and set `EXPO_PUBLIC_HUB_URL` or `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`. These values are public build settings. Enter the Sarvam key inside the app.

To check the source without an Android device or service credentials, run the test suite with the live integration suites excluded.

```sh
npm run typecheck
npm test -- --runInBand --testPathIgnorePatterns '/node_modules/|/live[_.]'
```

## How it fits together

```mermaid
flowchart LR
  You -->|text, voice, calls| Phone[Superbot on your phone]
  Phone <-->|thinks, hears, speaks, reads| Sarvam
  Phone <-->|conversations, memory| Service[Your account]
  Service <--> Apps[Your apps via Composio]
  Phone -->|signed jobs| Service
  Service <--> PC[Vivianne on your computer]
```

`src/core` is the assistant, with no React and no Expo in it. `src/bot` holds the rules for acting by itself.
`src/phone` gives it a phone: a store, sound, notifications and background time. `src/app` and `src/ui` draw it.
[`src/README.md`](src/README.md) has the rest.

<details>
<summary><b>Devices and conversations</b></summary>

Every device signed in to your account is connected; there is no code to type. Each phone makes a signing key of its
own and puts the public half in your account. A message for your computer becomes a job signed with it, and the computer
refuses one that no phone of yours signed. You can remove a phone under <kbd>Settings</kbd> → <kbd>Devices</kbd>.

A conversation that began on a computer goes on there: the phone sends your next message to it, and the computer uses the
folder and the model the conversation already has.
</details>

## Good to know

- Whoever gets into your account, or runs the service, could add a phone of their own to it and give your computers work.
  Your computer still asks before it changes anything or runs a command.
- Your Sarvam key is kept in your account too, encrypted, so you type it once. Whoever runs the service could read it.
- The service can read what is synced through it: conversations and memory are not end-to-end encrypted.
- Android decides when a closed app may look around, at most every 15 minutes. Reminders do not depend on that.
- The download is a test build signed with a test key. A later build may need this one uninstalled first.
