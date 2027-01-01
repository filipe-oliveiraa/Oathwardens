# Balance guide

All numbers are in [`src/sim/data.js`](../src/sim/data.js). This guide explains the rules behind them. It does not repeat the values, so it cannot go out of date with them.

## Rules taken from Bloons TD

The structure follows Bloons TD 5. The numbers are our own, because the towers and enemies are different.

| Rule | How it works here |
|---|---|
| A leak costs what is left of the enemy | `leak` is the cost of an unhurt enemy. A boss at 20% strength costs 20% of its `leak`, so damage is never wasted |
| Difficulty changes lives, prices and speed | Enemy health is the same on every difficulty |
| Two upgrade paths, one specialisation | Once a path reaches tier 2, the other stops at tier 1 |
| Income from kills and from finishing waves | Each player gets an equal share, whoever lands the kill |
| Every strong build has a counter | See the table below |

Further reading: [lives](https://bloons.fandom.com/wiki/Lives) and [difficulty](https://www.bloonswiki.com/Difficulty) in Bloons TD.

## Rules of our own

- **Two armours.** Physical armour only stops physical damage, and magic armour only stops magic. Magic armour also blocks slows, stuns, burns and poison.
- **Plate.** While physical armour holds, each physical hit loses a flat amount (`PLATE`). Many light hits suffer most.
- **Copies cost more.** Each tower of a kind you own makes the next one dearer (`COPY_COST`).
- **Stun protection.** After a stun, an enemy cannot be stunned again for a short time.
- **Oathbond.** A combo made by both players is stronger and pays both.

| Lazy build | What punishes it |
|---|---|
| Only arrows | Bone Knights, Barrow Ogres, the King's first phase |
| Only magic | Hexbound, the King's second phase |
| Only fire | Cinder Imps |
| Only ground slams or puddles | Gargoyles |
| Ignoring the hero | Everything from wave 12 |

## Targets

Bots give these results in `npm run balance`. Automated tests guard the ones marked with a star.

| Battle | Target |
|---|---|
| Story, any build | Wins nearly always * |
| Classic, two players, any two planned builds | Wins 90% or more, with lives lost * |
| Classic, any single tower type | Fewer lives left than the mixed build * |
| Classic, each hero across all builds | Win rates within 10 points of each other |
| Classic, hero left idle | Loses * |
| Heroic, two players | Wins about 25% to 90%, depending on the build |

Bots buy on a fixed plan, place towers roughly, and never plan combos. Use them to compare builds and catch mistakes. How hard the game *feels* still needs people.

## How to tune

1. Write down what you felt and in which wave.
2. Run `npm run balance 16` and read **lives lost by wave**.
3. Change one thing in `data.js`:

| Symptom | Change |
|---|---|
| Every wave is too easy or too hard | `hpScale` |
| One wave is off | That line in `WAVES` |
| Two players have it easier than one | `coopHp`, `coopIncome` |
| Nobody builds a tower | Its price first, then its damage |
| A boss decides everything | Its `pa`, or its `leak` |

4. Run `npm run balance 16` again and compare.
5. Run `npm test`, then raise `PROTOCOL`.

## The map

The road is one long path with one entrance and one exit. Its bends let a single tower cover the road more than once. In Bloons terms that is a beginner map. Harder maps would have a shorter road, fewer bends, or two entrances.
