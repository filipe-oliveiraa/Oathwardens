# Balance guide

All numbers are in [`src/sim/data.js`](../src/sim/data.js). This guide explains the rules behind them. It does not repeat the values, so it cannot go out of date with them.

## Rules taken from Bloons TD

The structure follows Bloons TD 5. The numbers are our own, because the towers and enemies are different.

| Rule | How it works here |
|---|---|
| A leak costs what is left of the enemy | `leak` is the cost of an unhurt enemy. An ogre at half strength costs half its `leak`, so damage is never wasted |
| A boss must not get through | It ends the battle, however weak it is |
| Difficulty changes lives, prices and speed | Enemy health is the same on every difficulty |
| Two upgrade paths, one specialisation | Once a path reaches tier 2, the other stops at tier 1 |
| Income from kills and from finishing waves | Each player gets an equal share, whoever lands the kill |
| Every strong build has a counter | See the table below |

Further reading: [lives](https://bloons.fandom.com/wiki/Lives) and [difficulty](https://www.bloonswiki.com/Difficulty) in Bloons TD.

## Rules of our own

- **Two armours.** Physical armour only stops physical damage, and magic armour only stops magic. Magic armour also blocks slows, stuns, burns and poison.
- **Plate.** While physical armour holds, each physical hit loses a flat amount (`PLATE`). Many light hits suffer most.
- **Copies cost more.** Each tower of a kind you own makes the next one dearer (`COPY_COST`).
- **Skills are ready each wave.** The first two skills reset when a wave starts, so waiting gains nothing. The ultimate does not.
- **Stun protection.** After a stun, an enemy cannot be stunned again for a short time.
- **Oathbond.** A combo made by both players is stronger, pays both, and fills the oath most.
- **The oath fills slowly.** Combos count at most once per short interval, so no tower fills it alone. A battle sees about three to six joint spells.
- **Perks come as a choice of three.** At least one fits your hero, so a bad draw is rare.
- **Twists are a bet.** One is mild, one is hard, and the hard one usually pays about three times as much. Both must agree.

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
| Classic, two players, any two planned builds | Wins about 90% or more, with lives lost * |
| Classic, any single tower type | Fewer lives left than the mixed build * |
| Classic, each hero alone across all builds | Win rates within 45 points of each other |
| Classic, hero left idle | Loses * |
| Classic, two players, easy or hard twists | About the same lives left. The risk is worth it, but not free |
| Classic, two players, no joint spell | Still wins, with clearly fewer lives |
| Heroic, two players | Wins about 40% to 95%, depending on the build and the heroes |

Bots buy on a fixed plan, place towers roughly, and never plan combos. Use them to compare builds and catch mistakes. How hard the game *feels* still needs people.

## How to tune

1. Write down what you felt and in which wave.
2. Run `npm run balance 16` and read **lives lost by wave**. Add a pattern to run only some battles: `npm run balance 16 'heroic duo'`.
3. Change one thing in `data.js`:

| Symptom | Change |
|---|---|
| Every wave is too easy or too hard | `MAP_HP`, or `hpScale` for how fast it rises |
| One wave is off | That line in `WAVES` |
| Two players have it easier than one | `coopHp`, `coopIncome` |
| Nobody builds a tower | Its price first, then its damage |
| A boss decides everything | Its `hp` and `pa` |
| Joint spells come too often or too rarely | `OATH` |

4. Run `npm run balance 16` again and compare.
5. Run `npm test`, then raise `PROTOCOL`.

## The map

![The map](map.jpg)

The road follows these rules:

- **One way in, one way out.** In Bloons terms this is a beginner map. Harder maps would have a shorter road, fewer bends, or two entrances.
- **Lanes close together.** A tower between two lanes reaches both.
- **Strong and weak spots.** The middle reaches the most road, so the two of you have something to agree on.
- **A last stretch.** The road doubles back before the shrine, which leaves a final chance to stop a leak.
- **Things in the way.** Ruins and crystals take up some of the good ground.

`MAP_HP` belongs to this road. A longer road gives towers more time, so enemies need more health. Set it again for every new map.
