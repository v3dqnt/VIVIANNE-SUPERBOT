# src

- `core/`: the assistant itself. No React, no Expo.
- `bot/`: when it may act by itself. A one-to-one port of Vivianne's rules, checked against the original.
- `client/`: the Vivianne service and the jobs for a computer.
- `logic/`: small rules with no React Native in them, with tests.
- `phone/`: what only a phone has: its store, sound, notifications, sign-in and background time.
- `ui/`: shared pieces, colours and what the screens read.
- `app/`: the screens (expo-router: each file is a route).
