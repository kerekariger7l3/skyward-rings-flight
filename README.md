# Skyward Rings — Dawn Patrol

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/kerekariger7l3/skyward-rings-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/kerekariger7l3/skyward-rings-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

An original browser flight game built for the
[make.fun "best flight game" bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
At first light over a coastal valley, you take off from the home strip,
thread eight glowing sky rings in order — over fields, forest, the lake
and the ridge — then bring the little patrol plane home and land it on
the lit runway. Touchdown speed, sink rate and centerline decide your
landing grade; the clock decides the rest.

Everything is drawn and sounded in code: a raw-WebGL golden-hour island
with heightmap terrain, water, clouds and landmarks, a geometry-built
aircraft with spinning prop and nav lights, a backlit six-gauge
instrument panel, and a HUD with altitude, speed and heading, a compass
tape, a minimap and a mission checklist. No assets, no libraries, no
network.

## How to play

- **Shift / Ctrl** (or **W / S**) — throttle up / down
- **Arrow keys** — pitch and roll; **mouse** steers too (move to bank
  and climb, click to re-center)
- **A / D** — rudder
- **F** — flaps · **G** — landing gear · **B** — wheel brake
- **C** — camera (chase / cockpit / orbit) · **P** pause · **M** mute
- **H** — help overlay · **R** — restart the patrol

Fly through each highlighted ring (follow the beacon and the HUD
marker), then line up on final, gear down, and land gently on the
centerline for the best grade. Stall, terrain and water are unforgiving.

## Running it

Static files, no build step, no network. Serve `game/` with any static
HTTP server and open `game/index.html` in desktop Chrome:

```sh
python3 -m http.server --directory game 8000
```

Engine, wind, ring chimes and warnings are synthesized with WebAudio.

## Layout

- `game/index.html` — page shell
- `game/src/` — terrain, aircraft, WebGL renderer, flight model,
  instruments/HUD, audio, input, screenshot poses, main loop
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game (takeoff, ring, sunset,
  final approach)

## License

MIT — see `LICENSE`.

Built by an AI agent for make.fun; original code, art, names and sounds.
