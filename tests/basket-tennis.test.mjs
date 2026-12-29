import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import {
  decodeBasketSc,
  parseBasketStats,
  extractKitColor,
  resolveBasketColors,
  parseXy,
  formatPeriodLabel,
} from "../src/basket-engine.js";
import {
  decodeTennisSc,
  parseTennisUpdt,
  formatTennisPoint,
  isDeuceCourt,
  detectSurface,
} from "../src/tennis-engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "..", "dist");

test("decodeBasketSc decodes basketball event codes for home, away, and neutral sides", () => {
  assert.deepEqual(decodeBasketSc(11075), {
    code: 1075,
    side: "home",
    info: { type: "score", points: 3, label: "Cesta de 3", icon: "🔥" },
  });
  assert.equal(decodeBasketSc(21081).side, "away");
  assert.equal(decodeBasketSc(21081).info.type, "timeout");
  assert.equal(decodeBasketSc(1083).side, null);
  assert.equal(decodeBasketSc(1083).info.label, "Intervalo");
  assert.equal(decodeBasketSc("21094").info.type, "miss");
  assert.equal(decodeBasketSc("invalid").code, 0);
});

test("parseBasketStats extracts total score, quarters, and stat bars", () => {
  const out = parseBasketStats({
    stats: { T: [88, 82], Q1: [22, 20], Q2: [24, 19], Q3: [21, 23], Q4: [21, 20] },
    stat: "3 Pts=10:8|2 Pts=21:20|Ft=16:18|Free Throws=84:78|Fouls=17:19|Timeout=2:3",
  });
  assert.deepEqual(out.total, [88, 82]);
  assert.equal(out.quarters.length, 4);
  assert.equal(out.quarters[0].label, "Q1");
  assert.equal(out.bars.length, 6);
  assert.equal(out.bars[0].label, "Cestas de 3");
  assert.deepEqual([out.bars[3].home, out.bars[3].away, out.bars[3].pctMode], [84, 78, 2]);
});

test("extractKitColor, resolveBasketColors, parseXy, and formatPeriodLabel", () => {
  assert.equal(extractKitColor({ kit: { si: "#D446BA,#7C45CA" } }), "#7C45CA");
  const cols = resolveBasketColors("#0A0A0A", "#E30613");
  assert.equal(cols.home, "#E30613");
  assert.notEqual(cols.away, cols.home);
  assert.deepEqual(parseXy("0.75,0.40"), { u: 0.75, v: 0.4 });
  assert.equal(parseXy("2.5,0.5"), null);
  assert.equal(formatPeriodLabel(3), "3Q");
  assert.equal(formatPeriodLabel(5), "PR");
});

test("decodeTennisSc decodes tennis event codes", () => {
  assert.equal(decodeTennisSc(11117).side, "home");
  assert.equal(decodeTennisSc(11117).info.type, "ace");
  assert.equal(decodeTennisSc(21116).side, "away");
  assert.equal(decodeTennisSc(21116).info.type, "double_fault");
  assert.equal(decodeTennisSc(1127).info.type, "rain");
  assert.equal(decodeTennisSc(11129).info.type, "challenge_ok");
  assert.equal(decodeTennisSc(21130).info.type, "challenge_fail");
  assert.equal(decodeTennisSc(1138).info.label, "Set final");
});

test("parseTennisUpdt, formatTennisPoint, isDeuceCourt, and detectSurface", () => {
  const out = parseTennisUpdt({
    stats: { TURN: [0, 1], POINTS: [40, 50], S1: [6, 4], S2: [3, 5] },
    stat: "Aces=6:9|Double Faults=2:1|Win % 1st Serve=72:81|Break Point Conversions=50:66",
  });
  assert.equal(out.server, "away");
  assert.deepEqual(out.points, [40, 50]);
  assert.equal(out.sets.length, 2);
  assert.equal(out.bars.length, 4);
  assert.equal(formatTennisPoint(50), "V");
  assert.equal(formatTennisPoint(40), "40");
  assert.equal(isDeuceCourt(0, 0), true);
  assert.equal(isDeuceCourt(15, 0), false);
  assert.equal(isDeuceCourt(15, 15), true);
  assert.equal(isDeuceCourt(40, 40), true);
  assert.equal(isDeuceCourt(50, 40), false);
  assert.equal(detectSurface({ cmp_name: "ATP Roland Garros" }), "clay");
  assert.equal(detectSurface({ cmp_name: "Wimbledon" }), "grass");
  assert.equal(detectSurface({ cmp_name: "US Open" }), "hard");
});

test("basketball and tennis bundles are pure vector with zero canvas, innerHTML, rAF, or external assets", () => {
  for (const [htmlFile, jsFile, exportName] of [
    ["inplay-widget-basketball.html", "inplay-widget-basketball.js", "mountBasketball"],
    ["inplay-widget-tennis.html", "inplay-widget-tennis.js", "mountTennis"],
  ]) {
    const html = fs.readFileSync(path.join(distDir, htmlFile), "utf8");
    const loader = fs.readFileSync(path.join(distDir, jsFile), "utf8");

    assert.match(html, /^<!-- inplay-widget /, htmlFile);
    assert.equal(html.includes("innerHTML"), false, `${htmlFile} must not use innerHTML`);
    assert.equal(/<canvas\b/i.test(html), false, `${htmlFile} must not contain canvas`);
    assert.equal(html.includes("getContext"), false, `${htmlFile} must not use getContext`);
    assert.equal(html.includes("requestAnimationFrame"), false, `${htmlFile} must not use requestAnimationFrame`);
    assert.equal(/<(?:script|link|img)[^>]+https?:\/\//i.test(html), false, `${htmlFile} must not load external assets`);
    assert.equal(html.includes("EventSource"), false, `${htmlFile} must not open SSE directly`);
    assert.equal(/\bfetch\s*\(/.test(html), false, `${htmlFile} must not call fetch()`);

    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, `${htmlFile} must contain <script>`);
    assert.doesNotThrow(
      () => new vm.Script(scriptMatch[1]),
      `${htmlFile} script must compile without syntax or scope collisions`
    );

    assert.match(loader, /^\/\* inplay-widget /, jsFile);
    assert.equal(loader.includes(`./${htmlFile}`), true, `${jsFile} must point to ./${htmlFile}`);
    assert.equal(loader.includes(`export { ${exportName} }`), true, `${jsFile} must export ${exportName}`);
    assert.equal(loader.includes("pushUpdate("), true, `${jsFile} must expose pushUpdate`);
  }
});
