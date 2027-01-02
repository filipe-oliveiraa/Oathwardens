# Architecture

The game is a static page. There is no backend to run: the host's browser owns the battle, and the other player's browser shows it.

## Overview

```mermaid
flowchart LR
  subgraph Host browser
    UI1[Interface] -->|commands| S[HostSession]
    S --> Sim[Sim: rules]
    Sim -->|snapshot and events| V1[World and sound]
  end
  subgraph Guest browser
    UI2[Interface] -->|commands| G[GuestSession]
    G --> V2[World and sound]
  end
  G -->|cmd| S
  S -->|snap, about 15 per second| G
```

| Path | Responsibility |
|---|---|
| `src/sim/data.js` | Every balance number |
| `src/sim/map.js` | Road, blocked areas, and the cells that hold surfaces |
| `src/sim/sim.js` | Battle rules. No graphics, timers or network |
| `src/session.js` | `HostSession` runs the rules. `GuestSession` follows them |
| `src/net.js` | Room codes, connection, heartbeat, error messages |
| `src/render/world.js` | Scene, camera, and turning events into effects |
| `src/render/actors.js` | Animated characters, from `characters.bin` and `characters.json` |
| `src/render/models.js`, `surface.js`, `fx.js` | Towers from building pieces, scenery from simple shapes, the road shader, particles |
| `src/ui/ui.js` | Battle interface and input |
| `src/main.js` | Menus, rooms and settings. Connects everything |
| `src/audio.js` | Sound effects and the score, synthesised in the browser |
| `tools/bake_characters.py`, `bake_towers.py` | Build the character files and the building pieces from the KayKit packs |
| `tools/build.mjs` | Bundles code, styles and fonts into one HTML file |

## The simulation

`Sim` has five entry points:

| Method | Use |
|---|---|
| `new Sim({ players, difficulty, seed })` | Starts a battle |
| `cmd(playerIndex, command)` | Applies a player's request. Returns `false` if it is refused |
| `step()` | Advances 1/30 of a second |
| `snapshot()` | Returns what a screen needs to draw |
| `drain()` | Returns the events since the last call, such as shots and combos |

All state lives in `sim.s` as plain JSON. That is how **Retry this wave** works: the state is saved as text when a wave starts. The same seed and commands always give the same battle, so bots and tests are repeatable.

Between waves the rules can wait for a choice. `offer` is a player's three perks, and `omen` holds the two twists and both votes. The next wave cannot start while either is open. A joint spell needs two `oath` commands close together. `vow` remembers the first one.

Surfaces are not free shapes. The road is split into cells one unit long, and each cell holds one surface at most. This keeps the rules fast and a snapshot small: the whole road is one short string.

## Characters

`tools/bake_characters.py` takes rigged KayKit models, changes their proportions, recolours them, adds weapons and our own pieces, and samples the animations the game uses. Spiders and wings are built in the script. The results are committed, so a normal build does not need Python.

Each kind of character is one mesh, drawn once per copy by the graphics card. `Actors` stores every animation frame as bone positions in a small texture, and each copy says which frame it shows. The processor does no animation work, so a hundred enemies cost about the same as one.

| Clip | Used for |
|---|---|
| `move` | Walking. Driven by distance walked, so feet do not slide and a stunned enemy freezes |
| `die` | Played by a corpse after the enemy is gone from the rules |
| `act` | Hero attacks, and a boss raising its bell |
| `idle`, `ult` | Heroes only |

A figure can play one clip on the legs and another above the hips, turned to one side. `upper()` in `Actors` does this, so heroes strike while walking.

## Towers

`TOWER_DEF` in `src/render/models.js` assembles each tower from building pieces and simple shapes, once per tier and path, and keeps the result. The Stonewarden borrows a golem from `Actors` and gives it back when the tower is sold.

## Hints for new players

`coach()` in `src/ui/ui.js` holds the hints in order. Each has a condition, a text, and optionally a button to highlight and spots to mark. The first one whose condition holds is shown. Keep each to one idea, and let it disappear when the player has done it. The introduction shows once per browser. The browser tests skip it, see `tools/browser.mjs`.

## Scenery

`buildGround()` and `buildProps()` in `src/render/world.js` paint the ground and place everything around the road. `PROPS` in `src/render/models.js` holds the shapes, and `GLOWS` holds the parts that shine. Mist, the portal, the pool and the light shafts are small shaders. Mist stays outside the battlefield, and nothing tall stands in front of the road. The two statues are characters in a stone colour.

Blocked areas come from `BLOCKERS` in `src/sim/map.js`, so what you see and where you can build always agree.

## When something goes wrong

| Event | What happens |
|---|---|
| The rules throw an error | `HostSession` goes back to the start of the wave. After three faults it pauses |
| One frame fails to draw | It is skipped. The next one is already scheduled |
| The host's tab closes or crashes | The start of each wave is saved in the browser. The title screen offers **Continue**, with a new room code for the ally. It costs a retry, so closing the tab is not a way around the limit |
| The graphics card resets | The game waits and carries on when it returns |
| The page runs for hours | Meshes and materials made during play are shared or reused. `npm run test:soak` checks that nothing grows |

A save only loads when `PROTOCOL` matches.

## Music

The score in `src/audio.js` is original and written as data: chords and tunes as note numbers. There are three pieces, for preparing, battle and boss. A change takes effect on the next bar. Notes are scheduled about a second ahead, so a slow frame never causes a gap.

## Online play

### Messages

Guest to host:

| Message | Meaning |
|---|---|
| `{t:'hero', k}` | Chose a hero |
| `{t:'ready'}` | Toggled ready in the room |
| `{t:'cmd', c}` | A battle command, for example `{c:'build', k:'arrow', x:-12, z:-4.5}` |
| `{t:'again'}` | Asks for a new battle after this one |

Host to guest:

| Message | Meaning |
|---|---|
| `{t:'lobby', lobby}` | Names, heroes and difficulty |
| `{t:'go'}` | The battle starts, or resumes after rejoining |
| `{t:'snap', s, ev, m}` | Snapshot, events, and speed or pause state |
| `{t:'back'}` | Return to the room |
| `{t:'no', why}` | Refused: room full or different version |

Both send `{t:'beat'}` every two seconds. After 12 seconds of silence the connection counts as lost.

### Trust

The guest's messages are treated as untrusted. `cmd()` checks every field, the price, and who owns the tower. Player names are always shown as text, never as markup. The host is trusted, because the host's browser runs the battle: a host could cheat.

### Disconnects

If the guest drops, the battle waits. They rejoin with the same code, and the next snapshot restores everything. If the host's game closes, see [saved battles](#when-something-goes-wrong).

### Matchmaking

The public PeerJS server only introduces the two browsers. Game data then goes directly between them, or through a PeerJS relay when no direct path exists.

To use your own [PeerServer](https://github.com/peers/peerjs-server), add `?peer=host:port` to the address on both computers. On an `https` page, the server needs `https` too.

### Versions

Raise `PROTOCOL` in `src/sim/data.js` whenever snapshots, commands or balance numbers change. Players with different values cannot join each other.

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| The host owns the battle | One source of truth, no server to pay for | The battle stops if the host leaves, and the guest feels a small delay |
| Full snapshots instead of changes only | A lost connection heals itself, and rejoining is trivial | More data per second |
| One HTML file | Works by double-click and can be sent as a file | The whole game downloads again on every update |
| Characters from a CC0 pack, restyled by a script | Real animation without an artist, and a consistent look | Most of the 4.1 MB page |
| Scenery, effects, sound and music made in code | Small, and easy to change | Less detail than hand-made art |
| The rules know nothing about graphics | Bots can play hundreds of battles in seconds | Every visual effect needs an event |

Two implementation notes that are easy to undo by accident:

- A Web Worker keeps time for the host, so the battle continues when the host's tab is in the background.
- The snapshot that removes a dead enemy arrives together with its death event. `World` keeps the fallen in `gone` for a second so effects know where they were.
- The top and bottom bars are slightly transparent. With fully opaque bars, Chromium can hide the wrong strip of the canvas.
