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
  <a href="#watch-superbot"><b>Watch</b></a> &nbsp;·&nbsp;
  <a href="https://github.com/v3dqnt/VIVIANNE-SUPERBOT/releases/download/v1.0.5-beta.1/vivianne-superbot-1.0.5-arm64.apk"><b>Download the APK</b></a> &nbsp;·&nbsp;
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

## Watch Superbot

[![Superbot launch trailer poster](https://www.ninesi.xyz/superbot/demos/trailer.jpg)](https://www.ninesi.xyz/superbot/demos/trailer.mp4)

[Watch the trailer](https://www.ninesi.xyz/superbot/demos/trailer.mp4) or open the [product site](https://www.ninesi.xyz/superbot). The trailer uses staged examples to illustrate the workflows. Follow the steps below to try them in the app.

## When this was built

The [first commit](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/commit/d017972) records the 24 December prototype. The hackathon entry is the phone app. The desktop agent, hosted service and rules ported into [`src/bot`](src/bot) predate the entry. The chapters below identify the changes built on top of that starting point.

## Install

[Superbot 1.0.5 beta](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/releases/tag/v1.0.5-beta.1) is a debug-signed test build for 64-bit ARM Android phones. The release includes a SHA-256 checksum.

1. Open this page on your phone and tap [**Download the APK**](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/releases/download/v1.0.5-beta.1/vivianne-superbot-1.0.5-arm64.apk).
2. Open the file. Android asks you to allow installs from your browser, and may warn that the app is not from the Play Store.
3. Sign in.
4. Open <kbd>Settings</kbd> → <kbd>Sarvam key</kbd> and paste your key from [dashboard.sarvam.ai](https://dashboard.sarvam.ai).

## Try it

1. **Ask in your language.** Open Chat. Choose Marathi as the reply language, then send a text or voice note asking for a short checklist for tomorrow. With a voice note, Saaras transcribes your request. Sarvam 105B produces the answer, with translation or spoken output where needed.
2. **Read a document.** Attach a photo of a sample agenda and ask for its action items. Sarvam Document AI reads the page so Superbot can answer from it.
3. **Follow through.** Ask for a reminder five minutes from now. Allow Android notifications and check Activity for the scheduled item. To try a watch, connect an app in <kbd>Settings</kbd> → <kbd>Apps</kbd> first.
4. **Optional desktop handoff.** Run Vivianne on your computer under the same account. Ask for a coding task, select the computer and confirm the job before it starts. Check <kbd>Needs you</kbd> when it finishes.

## What it does

The [1.0.1 update](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/49) includes bot creation, live chat status, clearer Places controls and a daily background step counter in Settings.

### 1. Talk in your language and read a document

Type, record a voice note or start a turn-by-turn call. Saaras transcribes voice input. Superbot can write in English or any of the 22 scheduled Indian languages. Bulbul speaks English and ten Indian languages. For Urdu it uses a Hindi voice, and for the remaining languages it uses English. A personal dictionary keeps names and familiar words in context. Attach a photographed page for Document AI, or open supported Office files and PDFs in the phone's local viewers.

[Calls #8](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/8) · [Files and language #10](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/10) · [22 languages #15](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/15) · [Personal dictionary](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/commit/45f0f91)

### 2. Remember context and keep going offline

Cloud memory follows the account across devices. Settings → Memory → Work memory lets you search recent delegated jobs and their results. The History tab shows why a fact was kept and links back to the conversation. A what-if keeps trial facts inside that conversation until you choose to keep or discard them. The offline outbox queues text, voice notes and files when a turn could not start. Activity shows what is waiting, and the pending reply offers Try now and Don't send.

[Account sync #3](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/3) · [Offline queue #38](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/38) · [Memory history #40](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/40)

### 3. Follow through with reminders, watches and chains

Set a one-time, daily or weekday reminder, or ask to be reminded when you arrive at a saved place. Arrival reminders need location permission. A watch checks a connected app for changes and can send a notification or call when appropriate. Activity shows the schedule, recent checks and outcomes. A chain can run up to five steps after a watch, reminder or finished job. When a step requires approval, the chain waits. A refusal or failed action stops the remaining steps.

[Recurring reminders](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/commit/42a207a) · [Watches and Activity #33](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/33) · [Event chains #34](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/34) · [Place reminders #37](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/37)

### 4. Work across apps and review actions

Connect apps through Composio in Settings. Cards show email, calendar events, Slack messages and GitHub pull requests. [Additional formats in #52](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/52) include support tickets from Freshdesk, Zendesk and Intercom, Salesforce and Intercom contacts, Confluence pages and Basecamp tasks. Outgoing messages are drafts until you send them. Superbot can draft a question for someone, watch for the answer after you send it and surface that answer in Activity. App permissions let you revoke an individual tool or disconnect Superbot's access to an entire app. Calendar suggestions and evening reviews propose changes for you to review. Settings → Other bots → Who owes what lets you confirm entries found in group chats and draft reminders without sending them automatically.

[Connected apps #5](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/5) · [Cards and drafts #12](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/12) · [Questions and replies #35](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/35) · [Evening review #36](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/36) · [Permissions #39](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/39) · [Expense ledger #41](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/41)

### 5. Delegate work to a PC or a cloud sandbox

Open bot settings and choose **Run delegated jobs**. On deployments with a sandbox-enabled worker, **Cloud** runs supported tasks in a restricted environment even when your PC is offline. Cloud jobs require Sarvam. Check Activity for progress and Work memory for recent results. Project coding still uses Vivianne on your PC.

[Cloud sandbox checks](https://github.com/v3dqnt/Vivianne-Rust/commit/6297f4f)

Pick the model and mode on the work card, then confirm the job. The Work view follows its progress, and Needs you shows finished work that is ready for you. A phone turn that reaches its limits can offer to hand off the rest and bring the result back into the same conversation. Desktop work needs a running Vivianne desktop app signed in to the same account. Cloud execution needs a Hub configured for it.

[Start work card](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/commit/54b612f) · [Live work #44](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/44) · [Cloud handoff #45](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/45) · [Desktop or cloud choice](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/commit/adbd4bd)

### 6. Create, switch and share bots

Tap the chat title to open Inbox. Tap Prime to open one persistent direct message thread. Older conversations stay stored outside Inbox. Use + to create or import a bot, then tap its name to chat. Choose an icon color, reply style and preferred worker under the gear beside Call. Automatic uses an available PC or cloud worker. Project coding still runs on a PC. [Prime and parent controls #51](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/51) let you edit instructions for the current bot and its children. Prime can edit any bot. In chat, ask for a prompt change, review the proposed instructions and save or discard them.

To turn a chat into a bot, open the chat, choose the gear and Create a child bot, then choose Turn this chat into a bot. The model reads the message text available on this phone. Review the draft for private information before saving or sharing. You can also draft instructions from a job description. Export a .bot.json file under Manage bots or import a file or pasted DNA from Inbox.

Every bot has Prime as its father. When another bot creates it, that bot is its mother. Only a parent chat can retire a bot through Manage bots. Names and exported files do not carry deletion rights. Type @ to consult up to four other local bots in order. They receive the request and earlier opinions without tools. Each bot has private personal and work facts on this phone. Shared account facts live in Settings → Memory. Open Prime’s gear and select a specialist to grant or revoke connected apps. Calls use Prime unless you requested a specialist callback. External messages still wait for Send.

[Inbox and bot DNA #50](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/50) · [Direct creation #49](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/49) · [Share and import #43](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/43) · [Bot-to-bot messages #42](https://github.com/v3dqnt/VIVIANNE-SUPERBOT/pull/42)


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

The bundled configuration uses the hosted Vivianne service and browser sign-in. For a custom service or native Clerk sign-in, copy [`.env.example`](.env.example) to `.env.local` and set `EXPO_PUBLIC_HUB_URL` or `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`. For native GitHub sign-in, enable GitHub for sign-in in the production Clerk instance used by the app and allow `vivianne://sso-callback` under Native applications. The separate browser flow needs `vivianne://callback` registered on the Hub OAuth client. These values are public build settings. Enter the Sarvam key inside the app.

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
- Android schedules background watches opportunistically. A watch interval is a request to the OS, so checks may happen later. Timed reminders use scheduled notifications.
- The download is a test build signed with a test key. A later build may need this one uninstalled first.
