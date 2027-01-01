# Oathwardens

Two-player co-op tower defence in the browser. Plain JavaScript, three.js, PeerJS. Live at https://filipe-oliveiraa.github.io/Oathwardens/. Pushing to `main` runs the tests. Only a release reaches players.

## Before you start

1. Read the top of `CHANGELOG.md` for what changed last and why.
2. Read the page that covers your change: `docs/architecture.md` (code, network, characters, music), `docs/balance.md` (numbers) or `CONTRIBUTING.md` (adding things).

## Commands

- `npm run build` writes `dist/index.html`. Browser tests use that file, so build first.
- `npm test` takes a few seconds. Run it after any change to `src/sim/`.
- `npm run balance 16` after any change to balance numbers.
- `CHROME=/path/to/chrome npm run test:online` after changes to network, session, menus or snapshots.

## Rules for the code

- `src/sim/` never imports graphics, timers or network. New visuals need an event from the rules.
- All balance numbers stay in `src/sim/data.js`.
- Raise `PROTOCOL` when snapshots, commands or balance numbers change.
- Treat everything from the other player as untrusted: validate it in `Sim.cmd()`, and show names with `textContent`.
- The guest must see everything the host sees. If the host's screen needs new state, add it to `snapshot()`.
- Only use art, fonts or music that is original or openly licensed. Credit it in `README.md`.
- Look at a picture of the game before you call a visual change done.

## Releases

Follow `docs/releasing.md`. Add every change to **Unreleased** in `CHANGELOG.md` as you make it. Never edit the version, the tags or a released changelog entry by hand. Release only when Filipe asks for it.

## Design goals

- Mythic, in the spirit of Divinity: Original Sin 2: elements combine, and two kinds of armour matter.
- Balanced like Bloons TD: every strong build has a counter.
- Made for two people who talk to each other. Computer first, phone later.

## Documentation

Update the documentation in the same commit as the change. A change is not finished without it.

| You changed | Update |
|---|---|
| Anything a player or developer notices | `CHANGELOG.md`: what, and the reason |
| Controls, commands, setup, credits | `README.md` |
| Structure, messages, a design decision | `docs/architecture.md` |
| The release process | `docs/releasing.md` |
| A balance rule or target | `docs/balance.md` |
| How to add or change something | `CONTRIBUTING.md` |

How to write it:

- Say what it does and why. Leave out what the code already shows.
- Short sentences, plain words, no filler, no praise, no em dashes.
- Each fact lives in one place. Link to it from elsewhere.
- Do not copy numbers out of `data.js`.
- Check every command, path and name against the repository.
- Delete what is no longer true.
