# Watercooler

*An office that forgets — see [README.id.md](README.id.md) for Bahasa Indonesia.*

A browser-based, RPG-style 2D office: characters walk freely on a tile map, enter rooms,
chat, and write on whiteboards. **Conversations are only visible to whoever is present
when they happen** — walk into a busy room and your screen stays empty; anything that
matters gets written to the board by the team.

Status: **M0–M2 complete** (fully local, no server yet). M3 (multiplayer) not started.

| Milestone | Scope | Status |
|---|---|---|
| M0 | Client engine: Tiled loader, collision, y-sort, camera, A*, tap-to-walk, touch dpad, integer scaling | ✅ |
| M1 | Tileset & character sprites (LimeZu Modern Interiors, 16×16), office map | ✅ |
| M2 | Per-room chat + **the forgetting mechanic** (witness rule), whiteboards, desk notes, coworker bots | ✅ |
| M3 | WS server + Postgres + multiplayer | — |
| M4 | Liveliness: bots sit at desks & visibly type before speaking, phone/coffee idle behavior, procedural ambient typing audio (WebAudio, zero assets), desk glow | ✅ |

## Running

```bash
npm install
npm run dev          # open http://localhost:5173
```

The game runs without assets (plain-color tile fallback). For full visuals, install the
assets (below).

Controls: WASD/arrows, or **tap a floor tile/room** (the character walks there via A*).
A dpad appears on touch screens. Right panel = room chat; *Papan* (board) & *Catatan*
(note) buttons live in the panel header; hover a message for **"→ papan"** (write it to
the room's whiteboard).

## Assets (not included in this repo)

Graphics use [Modern Interiors by LimeZu](https://limezu.itch.io/moderninteriors) —
**not distributed here** because its license forbids redistribution (the free version is
also non-commercial only). Setup:

1. Download the free pack from itch.io and extract it to `assets/Modern_Interiors_Free_v2.2/`
   (so that `assets/Modern_Interiors_Free_v2.2/Modern tiles_Free/` exists).
2. `npm run setup:assets` — copies the runtime files into `public/assets/`.

`assets/` and `public/assets/` are deliberately .gitignored. Full asset requirements:
[docs/KEBUTUHAN-ASET.md](docs/KEBUTUHAN-ASET.md) (ID).

## Testing

```bash
npm i -D puppeteer-core     # one-time (intentionally not in default devDependencies)
npm run dev                 # keep running in another terminal
node tests/m2-eval.mjs      # 23 headless e2e checks (requires Chrome installed)
```

The suite covers **the core product test**: enter a room mid-conversation → your chat
panel is empty (old messages never reach your client), the next message appears live,
leave the room → you stop receiving. Plus engine regressions: collision, y-sort,
camera jitter (idle *and* walking), dpad, integer scaling.

## Structure

```
src/
├─ core/    loop (fixed timestep), input (keyboard/tap/dpad), assets (image loader)
├─ render/  tilemap (Tiled JSON → drawImage), camera, ysort, sprites (character atlas)
├─ world/   collision (grid + wall-slide), pathfind (A*), actor, zones
├─ sim/     office (witness rule — the heart of the product), bots (simulated coworkers)
├─ ui/      chat, board, note, dpad (plain DOM, no framework)
└─ main.ts  integration
scripts/    genmap.mjs (Tiled map generator), tilecatalog.mjs (pack tile index), setup-assets.mjs
docs/       per-milestone module contracts (M0/M1/M2) + asset requirements (ID)
tests/      m2-eval.mjs (headless e2e)
```

Key technical decisions, per the product's technical plan: pure TypeScript + Canvas 2D
(no Phaser/React), Vite, Tiled JSON maps, client-authoritative movement, and
**message visibility enforced at the data layer — the UI never receives a message it
is not allowed to show**.

## License

Code: [MIT](LICENSE). The LimeZu graphical assets are **not** covered by MIT and are not
distributed in this repo — see the notice inside the LICENSE file.
