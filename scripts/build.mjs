#!/usr/bin/env node
// Bundles the widgets into self-contained, zero-dependency artifacts (pure SVG + CSS, no <canvas>):
// - dist/inplay-widget-soccer.html + dist/inplay-widget-soccer.js
// - dist/inplay-widget-basketball.html + dist/inplay-widget-basketball.js
// - dist/inplay-widget-tennis.html + dist/inplay-widget-tennis.js
// - dist/index.html, dist/playground-soccer.html, dist/playground-basketball.html, dist/playground-tennis.html
//
// Optional environment variable:
//   ALLOWED_ORIGINS="https://app.example.com,https://*.example.com" npm run build

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const srcDir = path.join(rootDir, "src");
const distDir = path.join(rootDir, "dist");

function gitShortSha() {
  try {
    return execSync("git rev-parse --short HEAD", { cwd: rootDir, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "dev";
  }
}

function stripModuleSyntax(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];\s*$/gm, "")
    .replace(/^\s*export\s+(?=(?:function|class|const|let|var)\b)/gm, "");
}

function readSrc(name) {
  return fs.readFileSync(path.join(srcDir, name), "utf8");
}

function isValidAllowedOriginPattern(entry) {
  if (/^https?:\/\/\*\.([a-z0-9-]+\.)+[a-z0-9-]+(?::\d{1,5})?$/i.test(entry)) {
    return true;
  }
  try {
    const parsed = new URL(entry);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.origin !== "null" &&
      parsed.origin === entry
    );
  } catch {
    return false;
  }
}

function parseBuildAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS || "";
  const entries = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  for (const entry of entries) {
    if (!isValidAllowedOriginPattern(entry)) {
      throw new Error(`Invalid ALLOWED_ORIGINS entry: "${entry}"`);
    }
  }
  return entries;
}

function buildOriginCheckSource(allowedOrigins) {
  const raw = stripModuleSyntax(readSrc("origin-check.js"));
  if (allowedOrigins.length === 0) return raw;
  const serialized = JSON.stringify(allowedOrigins).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  return raw.replace(
    "const BUILD_ALLOWED_ORIGINS = [];",
    () => `const BUILD_ALLOWED_ORIGINS = ${serialized};`
  );
}

function buildIframeHtml({ sha, title, css, markup, scripts, bootCall }) {
  return `<!-- inplay-widget ${sha}, npm run build -->
<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<style>
${css}
</style>
</head>
<body>
${markup}
<script>
(() => {
${scripts.join("\n")}
const root = document.querySelector('[data-ref="card"]');
if (root) ${bootCall}(root);
})();
</script>
</body>
</html>
`;
}

function build() {
  fs.mkdirSync(distDir, { recursive: true });
  const sha = gitShortSha();
  const allowedOrigins = parseBuildAllowedOrigins();
  const originJs = buildOriginCheckSource(allowedOrigins);

  // 1. Soccer
  const soccerHtml = buildIframeHtml({
    sha,
    title: "Live Match Tracker — Soccer",
    css: readSrc("widget.css"),
    markup: readSrc("widget-markup.html"),
    scripts: [
      originJs,
      stripModuleSyntax(readSrc("stage-svg.js")),
      stripModuleSyntax(readSrc("tracker-engine.js")),
      stripModuleSyntax(readSrc("bridge.js")),
    ],
    bootCall: "bootIframeWidget",
  });
  const loaderSoccerJs = `/* inplay-widget ${sha}, npm run build */
${originJs}
${stripModuleSyntax(readSrc("host-loader.js"))}
export { mountSoccer };
`;

  // 2. Basketball
  const basketHtml = buildIframeHtml({
    sha,
    title: "Live Match Tracker — Basketball",
    css: readSrc("basket.css"),
    markup: readSrc("basket-markup.html"),
    scripts: [
      originJs,
      stripModuleSyntax(readSrc("basket-stage-svg.js")),
      stripModuleSyntax(readSrc("basket-engine.js")),
      stripModuleSyntax(readSrc("basket-bridge.js")),
    ],
    bootCall: "bootBasketIframe",
  });
  const loaderBasketJs = `/* inplay-widget ${sha}, npm run build */
${originJs}
${stripModuleSyntax(readSrc("basket-host-loader.js"))}
export { mountBasketball };
`;

  // 3. Tennis
  const tennisHtml = buildIframeHtml({
    sha,
    title: "Live Match Tracker — Tennis",
    css: readSrc("tennis.css"),
    markup: readSrc("tennis-markup.html"),
    scripts: [
      originJs,
      stripModuleSyntax(readSrc("tennis-stage-svg.js")),
      stripModuleSyntax(readSrc("tennis-engine.js")),
      stripModuleSyntax(readSrc("tennis-bridge.js")),
    ],
    bootCall: "bootTennisIframe",
  });
  const loaderTennisJs = `/* inplay-widget ${sha}, npm run build */
${originJs}
${stripModuleSyntax(readSrc("tennis-host-loader.js"))}
export { mountTennis };
`;

  const outputs = [
    ["inplay-widget-soccer.html", soccerHtml],
    ["inplay-widget-soccer.js", loaderSoccerJs],
    ["inplay-widget-basketball.html", basketHtml],
    ["inplay-widget-basketball.js", loaderBasketJs],
    ["inplay-widget-tennis.html", tennisHtml],
    ["inplay-widget-tennis.js", loaderTennisJs],
  ];

  for (const [name, content] of outputs) {
    fs.writeFileSync(path.join(distDir, name), content, "utf8");
  }

  for (const page of [
    "index.html",
    "playground-soccer.html",
    "playground-basketball.html",
    "playground-tennis.html",
  ]) {
    if (fs.existsSync(path.join(srcDir, page))) {
      fs.writeFileSync(path.join(distDir, page), readSrc(page), "utf8");
    }
  }

  const originNote = allowedOrigins.length > 0 ? ` | ALLOWED_ORIGINS=${allowedOrigins.join(",")}` : "";
  console.log(
    `Build complete (${sha}${originNote}):\n` +
      outputs.map(([n, c]) => `  - dist/${n} (${Buffer.byteLength(c)} B)`).join("\n")
  );
}

build();
