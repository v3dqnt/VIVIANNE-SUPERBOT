# src/bot

How the bot behaves unasked and what keeps it safe: a one-to-one port of the Rust crate `vivianne-bots`, and of
`vivianne_core::unattended`, which it relies on. Same files, names, limits, order of checks and saved form.

`parity.json.gz` holds what the Rust crate itself answered to several thousand random calls. `parity.test.ts` replays them
here and expects the same answers. The Rust program that made it is `parity.rs.txt`.

One thing a phone cannot match: JavaScript reads the JSON number `1.0` as `1`, so a check whose arguments hold such a
number has another key than in Rust.
