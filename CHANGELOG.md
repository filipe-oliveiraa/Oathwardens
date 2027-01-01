# Changelog

What changed and why, newest first. Each entry names the reason, so a later change does not undo it by accident. New entries go under Unreleased. See [releasing](docs/releasing.md).

## Unreleased

## 0.4.0 (2027-01-01)

Protocol 3.

### Map

- The road is 25% longer and has more bends, with one strong spot in the middle and a last stretch before the shrine. Reason: the old road gave few decisions about where to build.
- New surroundings: a portal where enemies appear, a glowing pool, rune circles, standing stones, crystals, giant statues, floating islands, mist and light shafts. Reason: the old meadow was pretty but not mythical.
- Enemies have more health to match the longer road. Storm Obelisk deals slightly less damage, and Earthbreaker slightly more.

### Stability

- A battle is saved at the start of every wave. After a crash or a closed tab, the host can continue it, alone or with the ally.
- A fault in the rules restarts the wave instead of freezing the game.
- The game survives a graphics card reset.
- Fixed a leak: every tower built or upgraded, and every battle started, kept some graphics memory until the page was closed.
- Characters cost the graphics card about half as much work.

## 0.3.0 (2027-01-01)

### Characters and music

- Replaced the block figures with animated characters based on the CC0 KayKit packs, with smaller heads and longer legs. Reason: the old ones looked like toys.
- Enemies now have death animations. Fixed a bug that removed them before any death effect could play.
- Replaced the ambient music with an original score: preparing, battle and boss. Added the M key and a music switch. Reason: the old music had no tune and did not feel like a battle.
- The page grew from 0.9 MB to 3.4 MB because of the characters.

### Releases

- The title screen shows the version and links to the patch notes.
- The live game now changes only with a release, no longer with every push. Reason: unfinished work should not reach players.

## 0.2.1 (2027-01-01)

- Fog and the edge of the ground no longer show when the window is taller than it is wide.

## 0.2.0 (2027-01-01)

Protocol 2.

- A leaking enemy costs lives in proportion to its remaining strength. Reason: a boss at 1% health used to end the game.
- Difficulty changes lives, prices and speed, no longer enemy health. Reason: this is how Bloons TD does it, and it stays readable.
- Moved pressure from the last boss into the middle waves. Reason: bots lost nothing before wave 16.
- Made Oathblade stronger. Reason: it won 63% of Classic bot battles, the others 92% or more.

## 0.1.0 (2027-01-01)

Protocol 1.

- One level with 20 waves, six towers, four heroes, three difficulties.
- Online play for two by room code, with the host running the battle.
