# Harbour Lights — Night Harbour League

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/fahrimoh004-stack/best-soccer-game-01/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/fahrimoh004-stack/best-soccer-game-01/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

Seven-a-side soccer under the floodlights of the Night Harbour League.
You are **Lantern Rovers** (teal and gold), the dockside side, against
**Ironbridge United** (crimson), the ironworks team from across the water.
The whole pitch is always in view: striped turf, packed stands, sponsor
hoardings, four floodlight pylons and a crowd that bounces when the net
bulges. A home goal is greeted by the harbour foghorn.

## The match

- **Full match flow** — title screen with match length (1/2/3 minutes,
  shown on a 90-minute clock) and difficulty (Amateur / Pro / Legend),
  kickoff countdown, goal celebrations with confetti and a kickoff reset,
  and a full-time screen with shots, shots on target, possession, corners
  and saves, plus an instant rematch.
- **7v7 with goalkeepers** — formation shape that shifts with the ball,
  support runs, pressing and containing, marking, and keepers who set
  themselves on the bisector, rush loose balls, dive at shots, parry or
  hold, and distribute short or long.
- **Shaping a move pays** — passes are led into a teammate's stride,
  through-balls split the defence for a runner, wide players whip crosses
  into a packed box, and sprinting knocks the ball ahead where it can be
  nicked. Stamina governs how long you can burn.
- **Real ball flight** — friction, first-touch control, blocks, deflections,
  shots that rise with a separating shadow and can sail over the bar,
  posts that clang, nets that ripple, and correct restarts: throw-ins,
  corners and goal kicks.
- **Broadcast feel** — scoreboard bug with clock, stamina bar, event ticker
  ("Parried by Voss!", "Off the post!"), charge meter with aim arrow, crowd
  that swells with the play, and fully synthesized WebAudio sound: whistle,
  boot on ball, post clang, crowd surge and the foghorn. No audio files,
  no images, no libraries, no network requests.

## Controls

| Action | Keys | Mouse |
| --- | --- | --- |
| Move | WASD / arrow keys | — |
| Sprint (drains stamina) | Shift | — |
| Pass to best teammate | J or Z | quick click toward a teammate |
| Through-ball | K or X | right-click into space |
| Shoot (hold to charge) | hold L / Space, release | hold, release toward pointer |
| Press & tackle | J or Z | click |
| Slide tackle | K or X | right-click |
| Switch player | Q or Tab | — |
| Pause | P or Esc | — |
| Mute | M | — |
| Rematch / restart | Enter / R | click on full-time screen |

Control switches automatically to the teammate who receives your pass.
Aim passes and shots with your movement direction, or stand still and face
the pointer. Overcharging a shot from close range will sky it — as it
should.

## Run it locally

Requires Node 22+ (only for the tiny static server; the game itself is
plain HTML/CSS/JS with no build step):

```sh
node serve.ts            # serves game/ on http://localhost:8080/
node serve.ts --port 9000
```

Then open the printed URL in a browser. You can also open
`game/index.html` directly from disk.

Deterministic screenshot scenes are built in, e.g.
`http://localhost:8080/?shot=action&seed=7` (also `title`, `goal`,
`fulltime`); see `shots.json`.

## Entry layout

```
game/index.html        page shell, loads the modules in order
game/src/config.js     pitch geometry, kits, formations, difficulties
game/src/random.js     seeded RNG and numeric helpers
game/src/audio.js      synthesized whistle, kicks, crowd, foghorn
game/src/input.js      keyboard/mouse state and pointer aim
game/src/world.js      match state, squads, kickoff placement, anchors
game/src/physics.js    dribbling, ball flight, posts, tackles, every kick
game/src/ai.js         pressing, carrier decisions, goalkeeper play
game/src/match.js      match flow, clock, human controls, restarts
game/src/render.js     stands, crowd, pitch, nets, players, ball, confetti
game/src/hud.js        scoreboard, ticker, banner, title/pause/full-time
game/src/shots.js      deterministic screenshot scenes
game/src/main.js       boot, letterboxing, animation loop
screenshots/           1280x720 captures of the game's own rendering
shots.json             the screenshot scenes and their URLs
main.ts                copies game/ + screenshots/ out, writes dossier.json
serve.ts               local static server for game/
```

MIT licensed; see `LICENSE`.
