# Changelog

What changed and why, newest first. Each entry names the reason, so a later change does not undo it by accident. New entries go under Unreleased. See [releasing](docs/releasing.md).

## Unreleased

## 0.5.2 (2027-01-02)

- Grave Fog covers the map again, as in 0.5.0. Towers still show "Range -20%" and the red band, without the mist around them. Reason: Filipe preferred the old look.

## 0.5.1 (2027-01-02)

Protocol 5.

### First battle

- A short introduction with three pictures before your first battle. **How to play** on the title screen opens it again. Reason: a first-time player did not know the genre.
- Hints now come one at a time, point at the button they mean, and mark good building spots on the map.
- During the first two waves, and after every move order, a circle shows how far your hero attacks. Reason: it was not clear that heroes attack by themselves.

### Heroes

- Heroes now visibly turn and strike while walking. They already did the damage, but only the walking animation played.
- The first two skills are ready at the start of every wave. The ultimate keeps its cooldown. Reason: waiting between waves was the best way to play.
- The Oathblade hits a little harder.

### Bosses

- A boss that reaches the shrine ends the battle, however weak it is. A warning appears on the last stretch, and the defeat screen names the boss. Reason: a nearly dead boss could walk in and you still won.
- The Hollow King has less health, because now he must be defeated.

### Grave Fog

- The fog no longer covers the map. Towers show "Range -20%" and a little mist, and a red band marks the range they lost. Reason: the fog hid the battle instead of explaining the penalty.

## 0.5.0 (2027-01-02)

Protocol 4.

### New choices

- **Perks.** After waves 2, 6, 10, 14 and 18, each of you picks one of three random perks for your hero. Reason: two battles with the same hero played the same.
- **Joint spell.** Cleared waves and combos fill the oath, the ring next to your skills. When it is full, both press R within two seconds. Every pair of heroes has its own spell. Reason: the game needed a big moment that takes two.
- **Wave twists.** Before waves 5, 9, 13 and 17 you agree on one of two twists. The harder one pays more. Reason: after one win you knew every wave.
- **Retries have a limit.** Story has no limit, Classic gives three per battle, Heroic none. Reason: with endless retries you could not lose.
- **Continue** costs a retry on Classic. Heroic allows it once, for a real crash.

### Towers

- New tower models from the same CC0 family as the characters. They grow with each upgrade, and the two paths look different. The Stonewarden is now a living golem. Reason: the old towers looked like toys next to the characters.
- The page grew from 3.7 MB to 4.1 MB.

### Balance

- Enemies gain health faster in late waves, and the Hollow King is tougher. Reason: perks and joint spells made every Heroic battle a win.
- The Frostbinder's Ice Lance hits harder. Reason: she was the weakest hero in the bot battles.

### Fixes

- A start-up fault no longer claims that 3D graphics are off. It shows the real error.
- The balance report tries every build with all hero pairs. Before, each build had one fixed pair, so a weak pair looked like a weak build.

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
