# Oathwardens

A two-player online co-op tower defence for the browser. Towers, one hero each, and elements that react on the road: oil and fire, water and lightning, poison and a spark.

One level, 20 waves, two bosses, three difficulties. Also playable alone.

## Play

```bash
npm install
npm run build
```

Open `dist/index.html`. It is a single file, so it runs from any web host or by double-click. One player hosts and shares the five-letter code, the other joins with it. Both need the same version.

| Input | Action |
|---|---|
| 1 to 6, click | Build (hold Shift to place several) |
| Click a tower, Z or X | Upgrade its first or second path |
| Right-click | Move your hero |
| Q, W, E | Aim a skill, then click. Press twice to cast at the cursor |
| Space | Ready, or change speed during a wave |
| G, F, H | Gift 50 gold, ping the map, send a heart |
| C, Esc | Codex, pause |

## Publish on GitHub Pages

In the repository settings, set Pages to deploy from GitHub Actions, then push to `main`. The workflow runs the tests, builds and deploys. From a web address, the host gets a link that fills in the code for the other player.

## How it is put together

| Path | What it does |
|---|---|
| `src/sim/data.js` | Every balance number: towers, enemies, waves, heroes, economy |
| `src/sim/sim.js` | The battle rules. No graphics, network or timers |
| `src/sim/map.js` | Road, blocked areas, surface cells |
| `src/session.js`, `src/net.js` | Host and guest sessions, room codes |
| `src/render/` | three.js scene, models, surface shader, effects |
| `src/ui/`, `src/audio.js` | Interface and synthesised sound |
| `tools/balance.mjs` | Bots that play the level and report win rates |

The host's browser owns the battle. It runs the rules 30 times a second and sends the state to the guest about 15 times a second. The guest sends only requests, and the host checks each one, so a guest cannot spend gold they do not have or sell the host's towers.

Room codes use the public PeerJS server to introduce the two browsers. Game data then travels directly between them, or through the PeerJS relay when a direct path fails. To use your own server, add `?peer=host:port` to the address on both sides.

If the host closes the tab, the battle ends. If the guest drops, the battle waits and they can rejoin with the same code.

## Test and balance

```bash
npm test               # rules, hostile input, balance guard
npm run balance 24     # 24 bot battles per strategy
npm run test:online    # two real browsers; set CHROME to an installed browser if needed
```

Targets when tuning: a varied build should beat any single-tower build on Classic, and two players with different builds should win more often than one.

## Licences of bundled parts

three.js and PeerJS are MIT. The fonts Grenze Gotisch and Alegreya Sans use the SIL Open Font License.
