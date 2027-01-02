# Oathwardens

A two-player online co-op tower defence for the browser. You each command a hero, build towers, and combine elements on the road: oil and fire, water and lightning, poison and a spark.

**[Play it in your browser](https://filipe-oliveiraa.github.io/Oathwardens/)**

![The final wave: the Hollow King and his skeletons, with a poison puddle exploding](docs/battle.jpg)

One level, 20 waves, two bosses, three difficulties. Between waves you pick perks for your hero and agree on twists. You can also play alone.

## Quick start

You need Node.js 22 or newer.

```bash
npm install
npm run build
```

Open `dist/index.html`. It is one self-contained file, so it runs by double-click or from any web host.

To play together, one of you picks **Host a game for two** and shares the five-letter code. The other picks **Join with a code**. You both need the same version of the game.

## Controls

| Input | Action |
|---|---|
| 1 to 6, then click | Build a tower. Hold Shift to place several |
| Click a tower, then Z or X | Upgrade its first or second path |
| Right-click | Move your hero |
| Q, W, E, then click | Cast a skill. Press the key twice to cast at the cursor |
| R | Joint spell, when the ring is full. Both press it within two seconds |
| Space | Ready for the next wave. During a wave, change speed |
| G, F, H | Gift 50 gold, ping the map, send a heart |
| M | Music on or off. Volume is in the pause menu |
| C | Codex: combos and enemies |
| Esc | Cancel, or pause for both players |
| Mouse wheel | Zoom |

## Commands

| Command | What it does |
|---|---|
| `npm run build` | Builds `dist/index.html` |
| `npm run dev` | Builds once and serves it on http://127.0.0.1:5173. Run it again after a change |
| `npm test` | Tests the rules, hostile input and balance targets |
| `npm run balance 24` | Bots play 24 battles per strategy and print win rates |
| `npm run test:online` | Two real browsers play together through a local matchmaking server |
| `npm run release -- minor` | Prepares a [release](docs/releasing.md) |
| `npm run test:soak -- 6` | Six battles in a row. Fails if memory keeps growing |
| `npm run test:play` | A bot plays a whole battle with real clicks and keys |

The browser tests and the release need a Chromium browser: run `npx playwright install chromium`, or set `CHROME` to the path of one you have. Build first, because they use `dist/index.html`.

## Publish on GitHub Pages

1. In the repository, open **Settings > Pages** and set **Source** to **GitHub Actions**.
2. Publish a [release](docs/releasing.md).

Private repositories need a paid GitHub plan for Pages. Once the game has a web address, the host gets an invite link that fills in the room code.

## Troubleshooting

| Problem | What to try |
|---|---|
| "No room with that code" | Check the code. The host must still have the room open |
| "Different versions of the game" | Reload the page, or send the same file again |
| "Could not connect directly" | Turn off a VPN, or try another network. You can also [run your own matchmaking server](docs/architecture.md#matchmaking) |
| The game closed in the middle of a battle | The host opens it again and picks **Continue**. At most one wave is lost. It costs a retry on Classic and works once on Heroic |
| The game is slow | Pause and turn on **Simple graphics** |
| "3D graphics are off" | Turn on hardware acceleration in the browser settings |

## More documentation

- [Architecture](docs/architecture.md): how the code fits together and how online play works
- [Balance guide](docs/balance.md): the design rules, targets and how to tune the numbers
- [Contributing](CONTRIBUTING.md): how to add a tower, an enemy, a wave, a perk or a twist
- [Releasing](docs/releasing.md): versions, patch notes and publishing
- [Changelog](CHANGELOG.md): what changed and why

## Credits and licences

Most characters are based on the [Adventurers](https://kaylousberg.itch.io/kaykit-adventurers) and [Skeletons](https://kaylousberg.itch.io/kaykit-skeletons) packs by Kay Lousberg, released under CC0. We changed their proportions, colours and equipment. Towers use pieces of his [Medieval Hexagon](https://kaylousberg.itch.io/kaykit-medieval-hexagon) and [Halloween Bits](https://kaylousberg.itch.io/halloween-bits) packs, also CC0. The music is original.

three.js and PeerJS use the MIT licence. The fonts Grenze Gotisch and Alegreya Sans use the SIL Open Font License.
