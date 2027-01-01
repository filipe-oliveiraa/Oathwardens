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
| `src/render/models.js`, `surface.js`, `fx.js` | Models from simple shapes, the road shader, particles |
| `src/ui/ui.js` | Battle interface and input |
| `src/main.js` | Menus, rooms and settings. Connects everything |
| `src/audio.js` | Sound and music, synthesised in the browser |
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

Surfaces are not free shapes. The road is split into cells one unit long, and each cell holds one surface at most. This keeps the rules fast and a snapshot small: the whole road is one short string.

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

If the guest drops, the battle waits. They rejoin with the same code, and the next snapshot restores everything. If the host closes the tab, the battle is lost.

### Matchmaking

The public PeerJS server only introduces the two browsers. Game data then goes directly between them, or through a PeerJS relay when no direct path exists.

To use your own [PeerServer](https://github.com/peers/peerjs-server), add `?peer=host:port` to the address on both computers. On an `https` page, the server needs `https` too.

### Versions

Raise `PROTOCOL` in `src/sim/data.js` whenever snapshots, commands or balance numbers change. Players with different values cannot join each other.

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| The host owns the battle | One source of truth, no server to pay for | The battle ends if the host leaves, and the guest feels a small delay |
| Full snapshots instead of changes only | A lost connection heals itself, and rejoining is trivial | More data per second |
| One HTML file | Works by double-click and can be sent as a file | The whole game downloads again on every update |
| Models, sound and effects made in code | No asset pipeline, small download | Less detail than hand-made art |
| The rules know nothing about graphics | Bots can play hundreds of battles in seconds | Every visual effect needs an event |

Two implementation notes that are easy to undo by accident:

- A Web Worker keeps time for the host, so the battle continues when the host's tab is in the background.
- The top and bottom bars are slightly transparent. With fully opaque bars, Chromium can hide the wrong strip of the canvas.
