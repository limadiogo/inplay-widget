# Live Soccer Match Tracker — Technical Specification

Pure vector SVG + CSS live match tracker for soccer (zero `<canvas>`, zero external runtime dependencies).

## 1. Visual Stage Layers

The soccer engine coordinates seven synchronized layers inside an isolated iframe:

1. **Stadium and Pitch (`stageBack`)**: 2.5D perspective stadium with circular stands, dark green surround, floodlights, vignette, 12-stripe grass pitch (`#339646` / `#2C883D`), FIFA regulation markings, corner flags, and 3D goals with nets. On a goal event, stadium flash bursts animate across the stands.
2. **Curved LED Billboard (`stageLed`)**: 3-sided LED ribbon around the pitch displaying configurable brand text (defaults to `LIVE`). Switches themes and messages for high-impact events (`GOAL`, `PENALTY`, `VAR`).
3. **2.5D Dynamic Camera**: Subtle pan and zoom driven by CSS transforms based on normalized ball coordinates `(x, y)` in `[0..1]`.
4. **Possession Polygon (`overlay-svg`)**: Directional SVG polygon shaded with the attacking team's resolved contrast color, smoothly fading in and out as possession shifts.
5. **Set-Piece Cones (`cone-layer`)**: Concentric radial cones rotated toward the target direction for throw-ins, corners, free kicks, goal kicks, and penalties.
6. **3D Vector Ball and Trajectory (`xy-blob`, `shotTrail`)**: Inline SVG soccer ball with pentagon panels, oval shadow, pulsing team ring, player label pill, and animated shot trajectory arc.
7. **Overlays, Ticker, and Tabs**: Fullscreen overlays (Goal, Penalty), floating event cards (cards, substitutions, VAR, offside, shots), animated lower event ticker, scoreboard header, and collapsible tabs (`Stats`, `Timeline`, and optional `Standings`).

## 2. Host → Iframe Payloads

### `feed` messages

| `kind` | Required / Key Fields | Description |
| :--- | :--- | :--- |
| `reset` | `home`, `away`, `colors` | Initializes team names, abbreviations, and kit colors |
| `period` | `phase` (`primeiro-tempo`, `intervalo`, `segundo-tempo`, `prorrogacao`, `penaltis`, `fim`) | Updates match phase and neutral match-status banners |
| `state` | `score: { home, away }`, `stats` | Updates scoreboard and summary statistics |
| `tick` | `clock`, `ball: { x, y }`, `possession`, `player`, `situation` (`safe` \| `attack` \| `danger`), `running` | Moves the ball, updates possession zone, camera, and live clock |
| `event` | `event: { type, team, minute, added, seq, position, player, ... }` | Triggers event cards, set-piece cones, trajectories, overlays, and timeline items |
| `subtitle` | `text` | Updates optional match subtitle |

### `updt` messages (optional extended stats)

Accepts a pipe-delimited `stat` string and/or `stats` object to populate extended metrics:

- Core: `Attacks`, `Dangerous Attacks`, `Possession %`, `On Target`, `Off Target`, `CORNER`
- Extended: `KP` (key passes), `PA` (passing accuracy), `CR` (crosses), `GS` (goalkeeper saves), `xG`
- Cards: `stats.y` (yellow), `stats.r` (red)

### `standings` messages (optional)

Sends league table rows in `{ payload }` to reveal the `Classificação` (Standings) tab. Sending `{ payload: null }` hides the tab.

## 3. Supported Soccer Events

See [`soccer-events.json`](./soccer-events.json) for the machine-readable catalog of supported event types, categories, set-piece geometries, and visual behaviors.
