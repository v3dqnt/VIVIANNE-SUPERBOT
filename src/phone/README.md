# src/phone

- `engine.ts`: one assistant for the screens and the background task, with its keys, settings and account.
- `background.ts`: a look around now and then while the app is closed. Android decides when, at most every 15 minutes.
- `clerk.ts`: the session of a sign-in inside the app, and where else the account is signed in.
- `sound.ts`: recording (AAC in ADTS form, 16 kHz) and speaking. `notes.ts`: notifications, reminders and rings.
- `where.ts`: where the phone is, asked for only when something near the person is wanted. `fence.ts`: the phone watches the places reminders wait for, with "all the time" location, and wakes the app on arriving.
- `device.ts`: this phone's own signing key. `storage.ts`: keys in the phone's secure store. `disk.ts`: everything else, in the app's own folder.
- `where.ts`: where the phone is, asked for only when something near the person is wanted.
- `device.ts`: this phone's own signing key, which also signs its messages to other bots. `storage.ts`: keys in the phone's secure store. `disk.ts`: everything else, in the app's own folder.
