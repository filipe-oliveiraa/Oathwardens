# Releasing

`main` is work in progress. Players get a release. Pushing to `main` runs the tests and changes nothing for players, unless the version number is new.

## Make a release

1. Check that every change is listed under **Unreleased** in the [changelog](../CHANGELOG.md), written for a player.
2. Play one battle on the build. For a balance change, also run `npm run balance 16`. For a `minor` or `major`, also run `npm run test:soak -- 6`.
3. Run the release command:

   ```bash
   npm run release -- minor
   ```

   It runs all tests, including two real browsers, then raises the version, dates the changelog and commits. It stops if something is missing.
4. Publish:

   ```bash
   git push origin main
   ```

5. Wait for **Test and release** in the Actions tab. It updates the live site, creates the tag, and publishes a GitHub release with the patch notes and the game as one file.
6. Open the [live game](https://filipe-oliveiraa.github.io/Oathwardens/). Check the version in the corner of the title screen, and join a room from a second tab.

## Which number to raise

| Kind | When | Example |
|---|---|---|
| `patch` | Fixes, and small balance changes | 0.3.0 to 0.3.1 |
| `minor` | New content or features: a tower, a map, an art update | 0.3.1 to 0.4.0 |
| `major` | 1.0.0 is the first version we call finished. After that, a change that replaces how the game plays | 0.9.0 to 1.0.0 |

The version is for people. `PROTOCOL` in `src/sim/data.js` is for the game: two players can only join each other when it matches. The release command refuses a change to the rules that did not raise it.

Avoid releasing while people are playing. A host who reloads loses the battle.

## When a release is broken

1. Undo it: `git revert <commit>`, or fix it.
2. Add a line under **Unreleased**.
3. Release a `patch`. Never reuse or move a version number.

If only the publishing step failed, fix the cause and run **Test and release** again from the Actions tab.
