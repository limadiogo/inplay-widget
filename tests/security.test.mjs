import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { resolveTeamColors } from "../src/tracker-engine.js";
import { mountSoccer } from "../src/host-loader.js";
import { mountBasketball } from "../src/basket-host-loader.js";
import { mountTennis } from "../src/tennis-host-loader.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const distDir = path.resolve(rootDir, "dist");

test("resolveTeamColors rejects CSS url() injection and non-string values", () => {
  const res = resolveTeamColors({
    home: { primary: "url(https://attacker.example/pixel)", secondary: "url(/internal)" },
    away: { primary: 12345, secondary: { evil: true } },
  });
  for (const value of Object.values(res)) {
    assert.match(value, /^#[0-9a-fA-F]{6}$/);
  }
});

test("all three host loaders reject javascript: and data: iframeUrl schemes", () => {
  const dummyContainer = { textContent: "", appendChild() {} };
  for (const mount of [mountSoccer, mountBasketball, mountTennis]) {
    assert.throws(
      () => mount(dummyContainer, { iframeUrl: "javascript:alert(1)" }),
      /Invalid iframeUrl protocol/
    );
    assert.throws(
      () => mount(dummyContainer, { iframeUrl: "data:text/html,<script>alert(1)</script>" }),
      /Invalid iframeUrl protocol/
    );
  }
});

test("built loaders enforce sandbox, height cap, and safe postMessage envelope order", () => {
  for (const jsFile of [
    "inplay-widget-soccer.js",
    "inplay-widget-basketball.js",
    "inplay-widget-tennis.js",
  ]) {
    const code = fs.readFileSync(path.join(distDir, jsFile), "utf8");
    assert.equal(code.includes('setAttribute("sandbox", "allow-scripts allow-same-origin")'), true, jsFile);
    assert.equal(code.includes("MAX_IFRAME_HEIGHT"), true, jsFile);
    assert.equal(code.includes("{ ...msg, source: CHANNEL }"), true, jsFile);
    assert.equal(code.includes("{ type: \"config\", ...config }"), false, jsFile);
  }
});

test("soccer iframe bundle does not read unauthenticated ?billboard= query param", () => {
  const html = fs.readFileSync(path.join(distDir, "inplay-widget-soccer.html"), "utf8");
  assert.equal(html.includes('params.get("billboard")'), false);
  assert.equal(html.includes(".slice(0, 64)"), true);
});

test("playgrounds enforce strict origin, source, and bounded height on resize messages", () => {
  for (const file of ["playground-basketball.html", "playground-tennis.html"]) {
    const html = fs.readFileSync(path.join(distDir, file), "utf8");
    assert.equal(html.includes("e.source !== f.contentWindow || e.origin !== location.origin"), true, file);
    assert.equal(html.includes("Number.isFinite(e.data.height)"), true, file);
    assert.equal(html.includes("4000"), true, file);
  }
});

test("build script rejects malicious ALLOWED_ORIGINS entries", () => {
  for (const badOrigin of [
    "https://example.com</script><script>alert(1)</script>",
    "https://example.com/$'",
    "javascript:alert(1)",
  ]) {
    assert.throws(() => {
      execFileSync(process.execPath, [path.join(rootDir, "scripts", "build.mjs")], {
        cwd: rootDir,
        env: { ...process.env, ALLOWED_ORIGINS: badOrigin },
        stdio: "pipe",
      });
    }, /Invalid ALLOWED_ORIGINS entry/);
  }
});
