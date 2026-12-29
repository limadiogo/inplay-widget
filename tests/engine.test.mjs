import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { isSameOrigin, isAllowedOrigin, parseAllowedOrigins } from "../src/origin-check.js";
import { resolveTeamColors, formatMinute, parseUpdtStats } from "../src/tracker-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.resolve(rootDir, "dist");

test("origin validation allows same-origin by default and supports explicit/wildcard allowlists", () => {
  assert.equal(isSameOrigin("https://app.example.com/x", "https://app.example.com/y"), true);
  assert.equal(isSameOrigin("https://other.example.com", "https://app.example.com"), false);
  assert.equal(isSameOrigin("null", "https://app.example.com"), false);

  // Default behavior (empty allowlist): same-origin only
  assert.equal(
    isAllowedOrigin("https://app.example.com", "https://app.example.com/inplay-widget-soccer.html"),
    true
  );
  assert.equal(
    isAllowedOrigin("http://127.0.0.1:4173", "http://127.0.0.1:4173/inplay-widget-soccer.html"),
    true
  );
  assert.equal(
    isAllowedOrigin("https://other.example.com", "https://app.example.com/inplay-widget-soccer.html"),
    false
  );

  // Explicit and wildcard allowlist
  const allowlist = parseAllowedOrigins("https://partner.example.org, https://*.example.com");
  assert.equal(
    isAllowedOrigin("https://partner.example.org", "https://cdn.widgets.dev/soccer.html", allowlist),
    true
  );
  assert.equal(
    isAllowedOrigin("https://live.example.com", "https://cdn.widgets.dev/soccer.html", allowlist),
    true
  );

  // Security rejections
  assert.equal(
    isAllowedOrigin("http://live.example.com", "https://cdn.widgets.dev/soccer.html", allowlist),
    false
  );
  assert.equal(
    isAllowedOrigin("https://example.com.evil.com", "https://cdn.widgets.dev/soccer.html", allowlist),
    false
  );
  assert.equal(
    isAllowedOrigin("https://example.com", "https://cdn.widgets.dev/soccer.html", allowlist),
    false
  );
  assert.equal(
    isAllowedOrigin("null", "https://cdn.widgets.dev/soccer.html", allowlist),
    false
  );
});

test("resolveTeamColors avoids dark unreadable colors and team color collisions", () => {
  const res = resolveTeamColors({
    home: { primary: "#F0F0F0", secondary: "#0A0A0A" },
    away: { primary: "#0A0A0A", secondary: "#262626" },
  });
  assert.equal(res.home, "#F0F0F0");
  assert.notEqual(res.away, "#0A0A0A");
  assert.notEqual(res.away, res.home);

  const same = resolveTeamColors({
    home: { primary: "#E30613" },
    away: { primary: "#E00815" },
  });
  assert.equal(same.home, "#E30613");
  assert.notEqual(same.away, "#E00815");
});

test("formatMinute formats regular minutes and stoppage time", () => {
  assert.equal(formatMinute({ minute: 45, added: 2 }, 2800), "45+2'");
  assert.equal(formatMinute({ minute: 13, added: 0 }, 780), "13'");
  assert.equal(formatMinute({}, 660), "11'");
});

test("parseUpdtStats extracts attacks, dangerous attacks, possession, and extra stats", () => {
  const updt = {
    stat: "Attacks=42:31|Dangerous Attacks=18:12|Possession %=58:42|On Target=4:2|Off Target=5:3|CORNER=6:2|KP=8:5|PA=0.84:0.79",
    stats: { y: [1, 2], r: [0, 1] },
  };
  const out = parseUpdtStats(updt);
  assert.deepEqual(out.attacks, { home: 42, away: 31 });
  assert.deepEqual(out.dangerousAttacks, { home: 18, away: 12 });
  assert.deepEqual(out.possession, { home: 58, away: 42 });
  assert.deepEqual(out.shots, { home: 9, away: 5 });
  assert.deepEqual(out.onTarget, { home: 4, away: 2 });
  assert.deepEqual(out.corners, { home: 6, away: 2 });
  assert.deepEqual(out.yellow, { home: 1, away: 2 });
  assert.deepEqual(out.red, { home: 0, away: 1 });
  assert.equal(out.extras.length, 2);
  assert.equal(out.extras[0].label, "Passes-chave");
  assert.equal(out.extras[1].label, "Precisão de passes");
});

test("soccer bundle is pure vector with zero innerHTML, canvas, rAF, or external assets", () => {
  const html = fs.readFileSync(path.join(distDir, "inplay-widget-soccer.html"), "utf8");
  const loader = fs.readFileSync(path.join(distDir, "inplay-widget-soccer.js"), "utf8");

  assert.match(html, /^<!-- inplay-widget /);
  assert.equal(html.includes("innerHTML"), false, "bundle must not use innerHTML");
  assert.equal(/<canvas\b/i.test(html), false, "bundle must not contain canvas");
  assert.equal(html.includes("getContext"), false, "bundle must not use getContext");
  assert.equal(html.includes("requestAnimationFrame"), false, "bundle must not use requestAnimationFrame");
  assert.equal(/<(?:script|link|img)[^>]+https?:\/\//i.test(html), false, "bundle must not load external assets");
  assert.equal(html.includes("bootIframeWidget"), true);

  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, "soccer bundle must include <script>");
  assert.doesNotThrow(() => new vm.Script(scriptMatch[1]), "soccer script must compile without syntax or scope errors");

  assert.match(loader, /^\/\* inplay-widget /);
  assert.equal(loader.includes("./inplay-widget-soccer.html"), true);
  assert.equal(loader.includes("export { mountSoccer }"), true);
  assert.equal(loader.includes("pushFeed("), true);
  assert.equal(loader.includes("pushStats("), true);
  assert.equal(loader.includes("pushStandings("), true);
});

test("iframe bundle has no standalone network fetch or EventSource", () => {
  const html = fs.readFileSync(path.join(distDir, "inplay-widget-soccer.html"), "utf8");

  assert.equal(html.includes("EventSource"), false, "iframe must not open SSE directly");
  assert.equal(/\bfetch\s*\(/.test(html), false, "iframe must not call fetch()");
  assert.equal(html.includes("localStorage"), false, "iframe must not access localStorage");
  assert.equal(html.includes("sessionStorage"), false, "iframe must not access sessionStorage");
});

test("standings tab and mobile compact mode are wired from source", () => {
  const html = fs.readFileSync(path.join(distDir, "inplay-widget-soccer.html"), "utf8");
  const loader = fs.readFileSync(path.join(distDir, "inplay-widget-soccer.js"), "utf8");

  assert.match(html, /data-tab="standings" data-ref="tabStandings" hidden>Classificação</);
  assert.equal(html.includes('data-ref="pane-standings"'), true);
  assert.equal(html.includes('data.type === "standings"'), true);
  assert.equal(html.includes("setStandings(data)"), true);
  assert.equal(html.includes("setCompact(on)"), true);
  assert.equal(loader.includes('type: "standings"'), true);
  assert.equal(loader.includes("compact: isCompact()"), true);
});

test("ALLOWED_ORIGINS build env variable injects configured origins into bundles", () => {
  execFileSync(process.execPath, [path.join(rootDir, "scripts", "build.mjs")], {
    cwd: rootDir,
    env: { ...process.env, ALLOWED_ORIGINS: "https://*.example.com,https://app.example.org" },
    stdio: "pipe",
  });
  try {
    const html = fs.readFileSync(path.join(distDir, "inplay-widget-soccer.html"), "utf8");
    assert.equal(
      html.includes('const BUILD_ALLOWED_ORIGINS = ["https://*.example.com","https://app.example.org"];'),
      true
    );
  } finally {
    // Restore default clean build without custom origins
    execFileSync(process.execPath, [path.join(rootDir, "scripts", "build.mjs")], {
      cwd: rootDir,
      env: { ...process.env, ALLOWED_ORIGINS: "" },
      stdio: "pipe",
    });
  }
});
