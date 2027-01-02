# Contributing

Set up the project with the [quick start](README.md#quick-start). Read the [architecture](docs/architecture.md) before changing the rules or the network code.

## Change a wave

Edit `WAVES` in `src/sim/data.js`. Each group is `[enemy, count, seconds between, delay before it starts]`:

```js
[['ogre', 4, 3.5, 0], ['imp', 20, 0.35, 5]],
```

Introduce a new enemy alone before mixing it with others.

## Add a perk

1. Add it to `PERKS` in `src/sim/data.js`. Use `null` as the hero if anyone may get it.
2. Apply it in `src/sim/sim.js` where the effect happens, with `this.has(playerIndex, 'key')`.

A test checks that every hero perk changes a battle.

## Add a twist

1. Add it to `TWISTS` in `src/sim/data.js`. Mark the harder ones with `hard: true`. Players are always offered one of each.
2. Apply it in `startWave()` or `spawn()` in `src/sim/sim.js`.
3. Optional: give it its own light in `MOODS` in `src/render/world.js`. Keep enemies and towers easy to tell apart.

## Change a joint spell

The text and size are in `PACTS` in `src/sim/data.js`, the effect is in `pact()` in `src/sim/sim.js`, and the visuals are in the `pact` event in `src/render/world.js`. A new hero needs a spell with each of the others.

## Change the map

1. Edit `WAYPOINTS` and `BLOCKERS` in `src/sim/map.js`. Keep neighbouring lanes at least 4.5 units apart, so a tower fits between them.
2. Set `MAP_HP` with the [tuning steps](docs/balance.md#how-to-tune).
3. Update the building spots in `startDemo()` in `src/main.js`, in `tools/playthrough.mjs` and in the tests. They fail when a spot is blocked.

## Add an enemy

1. Add it to `ENEMIES` in `src/sim/data.js`.
2. Add a character with the same key in `tools/bake_characters.py` and [rebuild the characters](#change-a-character). Use `face='x'`.
3. Add its height to `TALL` and its step length to `STRIDE` in `src/render/actors.js`.
4. Add its colour to the `die` event in `src/render/world.js`.
5. Use it in `WAVES`.

The wave preview and the codex pick it up by themselves.

## Change a character

You need Python 3 with numpy and Pillow, and the two KayKit packs. The commands to fetch them are at the top of the script.

```bash
python3 tools/bake_characters.py path/to/packs
npm run build
```

In `build()`, `body` sets the proportions, `color` recolours by hue, `props` adds weapons from the packs, and `extra` adds simple shapes. Commit the script together with `characters.bin` and `characters.json`.

## Add a tower

1. Add it to `TOWERS` in `src/sim/data.js`, with two paths of three tiers.
2. Add its attack to `towers()` in `src/sim/sim.js`. If it has a delayed hit, resolve it in `resolve()`.
3. Add a model to `TOWER_DEF` in `src/render/models.js`. See [change a tower's look](#change-a-towers-look).
4. Draw its attack in `event()` in `src/render/world.js`.
5. Extend the number keys in `src/ui/ui.js`, which stop at 6.

The balance report and tests include it automatically as a single-tower build.

## Change a tower's look

`TOWER_DEF` in `src/render/models.js` lists the parts of each tower for a given tier and path. `base` stands still, `top` turns or floats, and `lit` glows. Names that start with `@` are building pieces from `pieces.bin`.

To add a piece, name it in `PIECES` in `tools/bake_towers.py` and run the script. The commands to fetch the packs are at the top of it.

```bash
python3 tools/bake_towers.py path/to/packs
npm run build
```

## Add an effect

The rules never touch graphics. Emit an event with `this.ev('name', ...)` in `sim.js`, and draw it in `event()` in `world.js`. Events also travel to the guest, so keep them small.

## Before you push

```bash
npm test
npm run build
npm run test:online
```

Add your change to **Unreleased** in the [changelog](CHANGELOG.md). Players get it with the next [release](docs/releasing.md).

After a balance change, also follow the [tuning steps](docs/balance.md#how-to-tune).
