# inplay-widget

[![CI](https://github.com/limadiogo/inplay-widget/actions/workflows/ci.yml/badge.svg)](https://github.com/limadiogo/inplay-widget/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#)

Zero-dependency live sports **Match Tracker** widgets for **Soccer**, **Basketball**, and **Tennis** — built with pure HTML, CSS, SVG, and vanilla JavaScript.

Each widget compiles into a single self-contained HTML file designed to run inside a sandboxed `<iframe>`, driven entirely by strict origin-checked `postMessage` events from your host application.

> **Live Demo:** Enable GitHub Pages on this repository (or run `npm run build && npm run dev` locally) to try all three interactive playgrounds in the browser: [`https://limadiogo.github.io/inplay-widget/`](https://limadiogo.github.io/inplay-widget/).

---

## Preview

| Soccer | Basketball | Tennis |
| :---: | :---: | :---: |
| ![Soccer Match Tracker](./docs/images/soccer.png) | ![Basketball Match Tracker](./docs/images/basketball.png) | ![Tennis Match Tracker](./docs/images/tennis.png) |
| 12-stripe pitch, 3D goals, possession zones, set-piece cones, VAR & goal flashes | 2.5D parquet court, glass backboards, shot arcs (`+1`/`+2`/`+3`), rim bounces & timeouts | Hard, Clay & Grass courts, serve cones, shot trails, Ace / Break Point / Challenge overlays |

> **Note on UI Language:** Public APIs, build artifacts, and documentation are in English. On-screen widget labels (scoreboard headers, event names, and stats tabs) are currently in Brazilian Portuguese (`pt-BR`).

---

## Why `inplay-widget`?

- **Zero runtime dependencies & zero `<canvas>`**: 100% vector SVG + GPU-accelerated CSS animations (no `requestAnimationFrame` loops, no external fonts, scripts, or images).
- **Hardened iframe architecture**: Built bundles contain no `innerHTML`, `eval`, `fetch`, `EventSource`, `localStorage`, or `sessionStorage`. They work under strict Content-Security-Policy rules.
- **Transport-agnostic**: Feed live match data from WebSockets, Server-Sent Events (SSE), REST polling, or a local simulator.
- **Responsive & accessible**: Automatic iframe height resizing via `ResizeObserver`, mobile compact mode (`<= 600 px`), and `prefers-reduced-motion` support.
- **Customizable branding**: Update the curved 3-sided LED stadium billboard dynamically (`billboardText`, defaults to `LIVE`).

---

## Quick Start

Requires **Node.js 22+** (used only for bundling, tests, and the local dev server — no `npm install` needed).

1. **Build all widgets and playgrounds:**

   ```sh
   npm run build
   ```

   This generates self-contained files in `dist/`:
   - `dist/inplay-widget-soccer.html` + `dist/inplay-widget-soccer.js`
   - `dist/inplay-widget-basketball.html` + `dist/inplay-widget-basketball.js`
   - `dist/inplay-widget-tennis.html` + `dist/inplay-widget-tennis.js`
   - `dist/index.html` + `dist/playground-{soccer,basketball,tennis}.html`

2. **Run the test suite:**

   ```sh
   npm test
   ```

3. **Launch the local interactive playgrounds:**

   ```sh
   npm run dev
   ```

   Open `http://127.0.0.1:4173/` (customize the port with `PORT=8080 npm run dev`).

---

## Integration Guide

Serve the built `.html` and `.js` files from `dist/` as static assets. You can integrate the widgets either through the lightweight **ESM Host Loaders** or directly via **`<iframe>` + `postMessage`**.

### Option 1: ESM Host Loaders (Recommended)

Each sport ships a small ES module (`mountSoccer`, `mountBasketball`, `mountTennis`) that creates the iframe, avoids layout flash until `ready`, auto-resizes the iframe height, queues early messages, and handles responsive compact mode.

#### Imperative Push Mode (WebSocket, Polling, or Custom State)

```html
<div id="tracker"></div>
<script type="module">
  import { mountSoccer } from "./inplay-widget-soccer.js";

  const widget = mountSoccer(document.getElementById("tracker"), {
    billboardText: "MY BRAND",
    onReady: () => console.log("Widget mounted"),
  });

  // 1. Initialize match teams and colors
  widget.pushFeed({
    kind: "reset",
    home: { name: "Home FC", shortName: "HOM" },
    away: { name: "Away United", shortName: "AWY" },
    colors: {
      home: { primary: "#E30613", secondary: "#111318" },
      away: { primary: "#148C5C", secondary: "#FFFFFF" },
    },
  });

  // 2. Push scoreboard and live coordinates (normalized 0..1)
  widget.pushFeed({ kind: "period", phase: "primeiro-tempo" });
  widget.pushFeed({ kind: "state", score: { home: 1, away: 0 } });
  widget.pushFeed({
    kind: "tick",
    clock: 1245,
    ball: { x: 0.72, y: 0.44 },
    possession: "home",
    player: "Striker #9",
    situation: "attack", // "safe" | "attack" | "danger"
    running: true,
  });

  // 3. Trigger a match event
  widget.pushFeed({
    kind: "event",
    event: {
      type: "goal",
      team: "home",
      minute: 21,
      added: 0,
      seq: 1,
      player: "Striker #9",
    },
  });

  // Optional: push extended stats or league standings
  // widget.pushStats({ stat: "Attacks=42:31|Dangerous Attacks=18:12|Possession %=58:42" });
  // widget.pushStandings(standingsPayload);

  // Clean up when unmounting
  // widget.destroy();
</script>
```

#### Basketball & Tennis Examples

```js
import { mountBasketball } from "./inplay-widget-basketball.js";
import { mountTennis } from "./inplay-widget-tennis.js";

// Basketball
const basket = mountBasketball(document.getElementById("basket"), {
  billboardText: "HOOPS LIVE",
});
basket.pushUpdate({
  sp: "basket",
  pc: 3,
  et: 412,
  sc: 11075, // 1 = home, 1075 = 3-point made
  xy: "0.72,0.38",
  t1: { n: "Los Angeles Lakers", kit: { si: "#7C45CA,#FFDF1B" } },
  t2: { n: "Boston Celtics", kit: { si: "#148C5C,#FFFFFF" } },
  stats: { T: [57, 51], Q1: [24, 22], Q2: [18, 19], Q3: [15, 10] },
  stat: "3 Pts=9:6|2 Pts=13:14|Ft=4:5|Free Throws=80:83|Fouls=11:13|Timeout=4:3",
});

// Tennis
const tennis = mountTennis(document.getElementById("tennis"), {
  billboardText: "CENTER COURT",
  surface: "clay", // "hard" | "clay" | "grass"
});
tennis.pushUpdate({
  sp: "tennis",
  sc: 11117, // 1 = player 1, 1117 = Ace
  t1: { n: "Carlos Alcaraz" },
  t2: { n: "Jannik Sinner" },
  stats: { TURN: [1, 0], POINTS: [40, 30], S1: [6, 4], S2: [4, 3] },
  stat: "Aces=8:5|Double Faults=1:2|Win % 1st Serve=76:71|Break Point Conversions=50:33",
});
```

#### Optional SSE Streaming Mode

Pass `sseUrl` to let the loader subscribe to a Server-Sent Events stream with automatic exponential backoff (`2 s` → `30 s`). If your stream requires custom auth headers or a wrapper, pass `openStream`:

```js
const widget = mountSoccer(container, {
  sseUrl: "https://api.example.com/live/soccer/12345",
  openStream: (url) => new EventSource(url, { withCredentials: true }),
  billboardText: "LIVE",
});
```

#### Loader Options & Handle API

| Option | Type | Description |
| :--- | :--- | :--- |
| `iframeUrl` | `string \| URL` | Custom path to the widget HTML file (defaults to sibling `./inplay-widget-<sport>.html`) |
| `billboardText` | `string` | Text displayed on the curved 3-sided LED billboard (defaults to `"LIVE"`) |
| `compact` | `boolean` | Force compact mobile layout; omit to auto-detect via `(max-width: 600px)` |
| `surface` | `"hard" \| "clay" \| "grass"` | Tennis only: initial court surface |
| `sseUrl` | `string` | Optional SSE endpoint URL for automatic streaming |
| `openStream` | `(url: string) => EventSourceLike` | Optional custom stream factory when using `sseUrl` |
| `onReady` | `() => void` | Called when the iframe completes initialization |
| `onResize` | `(height: number) => void` | Called whenever the widget height changes |

Returned handle methods:
- **Soccer:** `pushFeed(payload)`, `pushStats(payload)`, `pushStandings(payload)`, `setConfig(config)`, `destroy()`
- **Basketball / Tennis:** `pushUpdate(payload)`, `setConfig(config)`, `destroy()`

---

### Option 2: Direct `<iframe>` + `postMessage` Protocol

All messages share the envelope `{ source: "inplay-widget", type, ... }`:

| Direction | `type` | Fields | Description |
| :--- | :--- | :--- | :--- |
| Host → Iframe | `init` | `{ billboardText?, compact?, surface? }` | Handshake sent on `iframe.onload`; triggers `ready` |
| Host → Iframe | `config` | `{ billboardText?, compact?, surface? }` | Updates billboard text, mobile mode, or tennis surface at runtime |
| Host → Iframe | `feed` | `{ payload }` | Soccer live feed message (`reset`, `period`, `state`, `tick`, `event`, `subtitle`) |
| Host → Iframe | `updt` | `{ payload }` | Basketball/Tennis match update, or Soccer extended stats |
| Host → Iframe | `standings` | `{ payload \| null }` | Soccer league standings table (`null` hides the tab) |
| Iframe → Host | `ready` | `{}` | Confirms iframe initialization after `init` |
| Iframe → Host | `resize` | `{ height }` | Reports content height in pixels whenever layout changes |

---

## Security & Deployment Tips

### 1. Cross-Origin Allowlist (`ALLOWED_ORIGINS`)

By default, every built widget accepts `postMessage` calls **only from the same origin** (`isSameOrigin`).

If you host the widget HTML files on a dedicated CDN or subdomain and embed them from another origin, pass a comma-separated `ALLOWED_ORIGINS` allowlist at build time:

```sh
ALLOWED_ORIGINS="https://app.example.com,https://*.example.com" npm run build
```

- Exact origins (`https://app.example.com`) match protocol, host, and port.
- Wildcard patterns (`https://*.example.com`) match HTTPS subdomains only and reject protocol downgrades (`http://`), opaque `"null"` origins, and suffix spoofing (`https://example.com.evil.com`).

### 2. Recommended CSP Headers

Because the iframe HTML bundles inline all CSS/JS and load zero external assets, you can serve them with a strict Content-Security-Policy:

```http
Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; frame-ancestors 'self' https://app.example.com;
```

### 3. Tips for Smooth Integration

- **Prevent layout shift:** The ESM loaders keep the iframe hidden until `ready` fires and then update `iframe.style.height` from `resize` events. If embedding manually, listen for `resize` and set `scrolling="no"`.
- **Update the LED billboard live:** Call `widget.setConfig({ billboardText: "CHAMPIONSHIP" })` at any time without reloading the iframe.
- **Keep coordinates normalized:** Soccer expects `ball: { x, y }` in `[0..1]` (`home` attacks left-to-right). Basketball accepts `xy: "0.72,0.38"` in `[0..1]`.
- **Automatic contrast safety:** Team colors are automatically adjusted if they are too dark for the dark theme or too similar to the opponent's kit.

---

## Project Structure

```text
├── src/
│   ├── origin-check.js         # Same-origin + build-time ALLOWED_ORIGINS validator
│   ├── stage-svg.js            # Soccer 2.5D vector stage, pitch, 3D goals, LED & ball
│   ├── tracker-engine.js       # Soccer event engine, scoreboard, stats & timeline
│   ├── bridge.js               # Soccer iframe postMessage bridge
│   ├── host-loader.js          # Soccer ESM loader (mountSoccer)
│   ├── basket-*.{js,css,html}  # Basketball stage, engine, bridge, loader & markup
│   ├── tennis-*.{js,css,html}  # Tennis stage, engine, bridge, loader & markup
│   ├── index.html              # Demo landing page
│   └── playground-*.html       # Interactive event simulators for all 3 sports
├── scripts/
│   ├── build.mjs               # Zero-dependency bundler
│   └── dev-server.mjs          # Local static preview server
├── tests/
│   ├── engine.test.mjs         # Origin validation, soccer engine & bundle integrity tests
│   └── basket-tennis.test.mjs  # Basketball & tennis engine & bundle integrity tests
├── docs/
│   ├── soccer-tracker-spec.md
│   ├── soccer-events.json
│   ├── basketball-tracker-spec.md
│   ├── tennis-tracker-spec.md
│   └── images/                 # Widget preview screenshots
└── .github/workflows/
    ├── ci.yml                  # Build & test workflow (ubuntu-latest, Node 22)
    └── pages.yml               # GitHub Pages demo deployment
```

---

## Technical Documentation

- [Soccer Match Tracker Specification](./docs/soccer-tracker-spec.md) & [Event Catalog](./docs/soccer-events.json)
- [Basketball Match Tracker Specification](./docs/basketball-tracker-spec.md)
- [Tennis Match Tracker Specification](./docs/tennis-tracker-spec.md)

---

## License

[MIT](./LICENSE) © 2026 Diogo Lima
