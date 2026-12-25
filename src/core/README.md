# src/core

The assistant itself. No React and no Expo here (a lint rule holds that), so another client can host it later.

- `assistant.ts`: threads, turns, tools, work given to Vivianne, questions, and what it does unasked.
- `world.ts`: everything it keeps, and reading that back safely.
- `rules.ts`: when it may speak, what it may ask, noticing changes, marking outside text. Ported from Vivianne's `crates/bots`.
- `memory.ts`: what it knows about the person, and finding the part that matters now.
- `sarvam.ts`: Sarvam's chat, Token Factory models, Saaras (hearing), Bulbul v4 (speaking) and Vision (reading documents).
- `composio.ts`: other apps, in three sessions with different rights.
