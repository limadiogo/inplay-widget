// Pure vector tennis stage (SVG + CSS), zero canvas and zero per-frame JS loops.
// Renders a 2.5D court with 3 selectable surfaces (Hard, Clay, Grass), curved LED billboard,
// service-box highlights, and a 3D foreground net.

const SVG_NS = "http://www.w3.org/2000/svg";

export const TENNIS_STAGE_W = 640;
export const TENNIS_STAGE_H = 224;

// Official tennis court dimensions (meters)
const COURT_L = 23.77;
const COURT_W = 10.97;
const SINGLES_W = 8.23;
const SERVICE_DIST = 6.4;
const CAM = { anguloGraus: 22, distM: 52 };
const QT = 0.89;
const PAD_X = 0.14;
const FAR_V = -0.15;
const NEAR_V = 1.14;
const BOARD_H_M = 1.05;
const DEFAULT_BILLBOARD = "LIVE";

export const SURFACES = {
  hard: {
    name: "hard",
    outerA: "#1A3D66",
    outerB: "#163458",
    innerA: "#2B609A",
    innerB: "#26578E",
    scoreBg: "#99BCFF",
    scoreFg: "#1C2F46",
    accent: "#4EE6CA",
  },
  clay: {
    name: "clay",
    outerA: "#8A4024",
    outerB: "#7D391F",
    innerA: "#BA5E37",
    innerB: "#AE5530",
    scoreBg: "#FF9F6A",
    scoreFg: "#732F18",
    accent: "#FFD580",
  },
  grass: {
    name: "grass",
    outerA: "#1B5227",
    outerB: "#184922",
    innerA: "#318443",
    innerB: "#2B773C",
    scoreBg: "#99DF9E",
    scoreFg: "#183F22",
    accent: "#D8F032",
  },
};

const PALETTE = {
  arenaTop: "#090D14",
  arenaBg: "#121822",
  line: "rgba(246, 249, 252, 0.94)",
  brandPanel: "#027B5B",
  brandGlyphTop: "#FFFFFF",
  brandGlyphBottom: "#F9DC1C",
  escuroContraste: "#111318",
};

function hexToRgb(hex) {
  const clean = (hex || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [34, 197, 94];
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function isLightColor(hex) {
  const [r, g, b] = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 165;
}

function f(n) {
  return Number(n.toFixed(2));
}

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

function addStops(grad, stops) {
  for (const [offset, color, opacity] of stops) {
    const attrs = { offset, "stop-color": color };
    if (opacity !== undefined) attrs["stop-opacity"] = opacity;
    el("stop", attrs, grad);
  }
  return grad;
}

function clearSvg(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

function createProjection(stageW, stageH) {
  const rad = (CAM.anguloGraus * Math.PI) / 180;
  const halfW = COURT_W / 2;
  const t = halfW * Math.cos(rad);
  const ratio = (CAM.distM - t) / (CAM.distM + t);

  const bFromW = Math.round(stageW * QT * 0.84);
  const hUnit = (halfW / COURT_L) * Math.sin(rad) * (1 + ratio) * 1.9;
  const maxBFromH = Math.round((stageH * 0.62) / hUnit);
  const b = Math.min(bFromW, maxBFromH);
  const a = Math.round(b * ratio);
  const h = Math.round(b * hUnit);

  const topSpace = Math.max(54, Math.round(stageH - h - 22));
  const proj = { a, b, h, r: ratio, y0: topSpace, cx: stageW / 2 };

  const yPlacaBase = projectPoint(proj, 0, FAR_V).y;
  const altPlacaLonge = boardHeightPx(proj, FAR_V);
  const yArqBase = yPlacaBase - altPlacaLonge;

  const apron = [
    projectPoint(proj, -PAD_X, FAR_V),
    projectPoint(proj, 1 + PAD_X, FAR_V),
    projectPoint(proj, 1 + PAD_X, NEAR_V),
    projectPoint(proj, -PAD_X, NEAR_V),
  ];
  const court = [
    projectPoint(proj, 0, 0),
    projectPoint(proj, 1, 0),
    projectPoint(proj, 1, 1),
    projectPoint(proj, 0, 1),
  ];

  return { W: stageW, H: stageH, proj, yPlacaBase, altPlacaLonge, yArqBase, apron, court };
}

function persp(proj, v) {
  return (proj.a * v) / (proj.b - (proj.b - proj.a) * v);
}

function projectPoint(proj, u, v) {
  const t = persp(proj, v);
  return {
    x: proj.cx + (u - 0.5) * (proj.a + (proj.b - proj.a) * t),
    y: proj.y0 + proj.h * t,
  };
}

function pxPerMeterX(proj, v) {
  return (proj.a + (proj.b - proj.a) * persp(proj, v)) / COURT_L;
}

function pxPerMeterY(proj, v) {
  const d = proj.b - (proj.b - proj.a) * v;
  return (proj.h * proj.a * proj.b) / (d * d) / COURT_W;
}

function pxPerMeterZ(proj, v, meters) {
  return meters * pxPerMeterX(proj, v) * 0.92;
}

function aspectAt(proj, v) {
  return pxPerMeterY(proj, v) / pxPerMeterX(proj, v);
}

function boardHeightPx(proj, v) {
  return Math.max(9.5, pxPerMeterZ(proj, v, BOARD_H_M));
}

function ptsStr(pts) {
  return pts.map((p) => `${f(p.x)},${f(p.y)}`).join(" ");
}

function quadD(pts) {
  return `M${f(pts[0].x)},${f(pts[0].y)} L${f(pts[1].x)},${f(pts[1].y)} L${f(pts[2].x)},${f(pts[2].y)} L${f(pts[3].x)},${f(pts[3].y)} Z`;
}

function buildStadium(svg, layout, defs) {
  const { W, H, proj, yArqBase } = layout;
  addStops(el("linearGradient", { id: "tnStandsGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [
    ["0%", PALETTE.arenaTop],
    ["100%", PALETTE.arenaBg],
  ]);
  addStops(el("linearGradient", { id: "tnSurroundGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [
    ["0%", "#0D131D"],
    ["45%", "#141D2A"],
    ["100%", "#0A0F17"],
  ]);

  el("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#tnSurroundGrad)" }, svg);
  el("rect", { x: 0, y: 0, width: W, height: f(Math.max(24, yArqBase + 6)), fill: "url(#tnStandsGrad)" }, svg);

  // Degraus e silhuetas sutis de público do estádio de tênis
  const rows = 4;
  for (let i = 0; i < rows; i++) {
    const y = 7 + i * ((Math.max(28, yArqBase) - 10) / rows);
    el("line", { x1: 0, y1: f(y), x2: W, y2: f(y), stroke: "rgba(255,255,255,0.06)", "stroke-width": 1 }, svg);
    for (let x = 16 + (i % 2) * 8; x < W - 12; x += 20) {
      const fill = (x + i * 5) % 4 === 0 ? "#cbd5e1" : x < proj.cx ? "var(--p1-color)" : "var(--p2-color)";
      el("rect", { x: f(x), y: f(y - 2.6), width: 3.2, height: 2, rx: 0.7, fill, opacity: 0.28 }, svg);
    }
  }
}

function buildCourt(svg, layout, defs, surface) {
  const { proj, apron, court } = layout;
  const apronClip = el("clipPath", { id: "tnApronClip" }, defs);
  el("polygon", { points: ptsStr(apron) }, apronClip);
  const courtClip = el("clipPath", { id: "tnCourtClip" }, defs);
  el("polygon", { points: ptsStr(court) }, courtClip);

  addStops(el("radialGradient", { id: "tnCourtLight", cx: "50%", cy: "48%", r: "60%" }, defs), [
    ["0%", "#FFFFFF", 0.14],
    ["55%", "#FFFFFF", 0.04],
    ["100%", "#000000", 0.24],
  ]);

  // Área externa da quadra (apron)
  el("path", { d: quadD(apron), fill: surface.outerA }, svg);
  // Borda sutil do apron
  el("path", {
    d: quadD(apron),
    fill: "none",
    stroke: "rgba(255,255,255,0.12)",
    "stroke-width": 0.8,
  }, svg);

  // Área jogável da quadra
  el("path", { d: quadD(court), fill: surface.innerA }, svg);

  // Faixas sutis (mais visíveis na grama, suaves no piso duro/saibro)
  const stripesG = el("g", { "clip-path": "url(#tnCourtClip)" }, svg);
  const stripeCount = surface.name === "grass" ? 10 : 6;
  for (let i = 0; i < stripeCount; i++) {
    if (i % 2 === 1) {
      const u0 = i / stripeCount;
      const u1 = (i + 1) / stripeCount;
      el("path", {
        d: quadD([
          projectPoint(proj, u0, 0),
          projectPoint(proj, u1, 0),
          projectPoint(proj, u1, 1),
          projectPoint(proj, u0, 1),
        ]),
        fill: surface.innerB,
        opacity: surface.name === "grass" ? 0.72 : 0.35,
      }, stripesG);
    }
  }

  // Realces dinâmicos (metade do sacador + caixa de saque alvo)
  const serveHalfPoly = el("polygon", {
    class: "serve-half-poly",
    points: "",
    fill: "#ffffff",
    opacity: 0,
  }, stripesG);
  const serveBoxPoly = el("polygon", {
    class: "serve-box-poly",
    points: "",
    fill: surface.accent,
    opacity: 0,
  }, stripesG);

  // Iluminação e vinheta
  el("path", { d: quadD(apron), fill: "url(#tnCourtLight)" }, svg);

  // Linhas oficiais da quadra de tênis
  const alleyV = (COURT_W - SINGLES_W) / 2 / COURT_W;
  const svcLeftU = (COURT_L / 2 - SERVICE_DIST) / COURT_L;
  const svcRightU = (COURT_L / 2 + SERVICE_DIST) / COURT_L;

  const linesG = el("g", {
    fill: "none",
    stroke: PALETTE.line,
    "stroke-width": 1.35,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }, svg);

  // Retângulo externo (duplas)
  el("path", { d: quadD(court) }, linesG);

  // Linhas laterais de simples
  const sTopL = projectPoint(proj, 0, alleyV);
  const sTopR = projectPoint(proj, 1, alleyV);
  const sBotL = projectPoint(proj, 0, 1 - alleyV);
  const sBotR = projectPoint(proj, 1, 1 - alleyV);
  el("line", { x1: f(sTopL.x), y1: f(sTopL.y), x2: f(sTopR.x), y2: f(sTopR.y) }, linesG);
  el("line", { x1: f(sBotL.x), y1: f(sBotL.y), x2: f(sBotR.x), y2: f(sBotR.y) }, linesG);

  // Linhas de saque (esquerda e direita)
  const slT = projectPoint(proj, svcLeftU, alleyV);
  const slB = projectPoint(proj, svcLeftU, 1 - alleyV);
  const srT = projectPoint(proj, svcRightU, alleyV);
  const srB = projectPoint(proj, svcRightU, 1 - alleyV);
  el("line", { x1: f(slT.x), y1: f(slT.y), x2: f(slB.x), y2: f(slB.y) }, linesG);
  el("line", { x1: f(srT.x), y1: f(srT.y), x2: f(srB.x), y2: f(srB.y) }, linesG);

  // Linha central de saque (entre as duas linhas de saque)
  const scL = projectPoint(proj, svcLeftU, 0.5);
  const scR = projectPoint(proj, svcRightU, 0.5);
  el("line", { x1: f(scL.x), y1: f(scL.y), x2: f(scR.x), y2: f(scR.y) }, linesG);

  // Marcas centrais das linhas de base
  const cmL0 = projectPoint(proj, 0, 0.5);
  const cmL1 = projectPoint(proj, 0.018, 0.5);
  const cmR0 = projectPoint(proj, 1, 0.5);
  const cmR1 = projectPoint(proj, 0.982, 0.5);
  el("line", { x1: f(cmL0.x), y1: f(cmL0.y), x2: f(cmL1.x), y2: f(cmL1.y) }, linesG);
  el("line", { x1: f(cmR0.x), y1: f(cmR0.y), x2: f(cmR1.x), y2: f(cmR1.y) }, linesG);

  // Sombra da rede no piso
  const netShTop = projectPoint(proj, 0.514, -0.02);
  const netShBot = projectPoint(proj, 0.514, 1.02);
  el("line", {
    x1: f(netShTop.x),
    y1: f(netShTop.y),
    x2: f(netShBot.x),
    y2: f(netShBot.y),
    stroke: "rgba(0, 0, 0, 0.28)",
    "stroke-width": 4,
  }, svg);

  return { serveHalfPoly, serveBoxPoly, alleyV, svcLeftU, svcRightU };
}

function buildNet(netSvg, layout) {
  const { proj } = layout;
  const netG = el("g", { class: "tennis-net-group" }, netSvg);

  const farFoot = projectPoint(proj, 0.5, -0.045);
  const nearFoot = projectPoint(proj, 0.5, 1.045);
  const farH = pxPerMeterZ(proj, -0.045, 1.07);
  const nearH = pxPerMeterZ(proj, 1.045, 1.07);
  const centerFoot = projectPoint(proj, 0.5, 0.5);
  const centerH = pxPerMeterZ(proj, 0.5, 0.914);

  const farTop = { x: farFoot.x, y: farFoot.y - farH };
  const nearTop = { x: nearFoot.x, y: nearFoot.y - nearH };
  const midTop = { x: centerFoot.x, y: centerFoot.y - centerH };

  // Corpo translúcido da rede
  el("path", {
    d: `M${f(farFoot.x)},${f(farFoot.y)} L${f(farTop.x)},${f(farTop.y)} Q${f(midTop.x)},${f(midTop.y)} ${f(nearTop.x)},${f(nearTop.y)} L${f(nearFoot.x)},${f(nearFoot.y)} Z`,
    fill: "rgba(10, 16, 24, 0.34)",
  }, netG);

  // Malha vertical da rede
  const vSteps = 18;
  for (let i = 1; i < vSteps; i++) {
    const t = i / vSteps;
    const v = -0.045 + t * 1.09;
    const foot = projectPoint(proj, 0.5, v);
    const h = pxPerMeterZ(proj, v, 0.914 + 0.156 * Math.abs(t - 0.5) * 2);
    el("line", {
      x1: f(foot.x),
      y1: f(foot.y),
      x2: f(foot.x),
      y2: f(foot.y - h),
      stroke: "rgba(255, 255, 255, 0.24)",
      "stroke-width": 0.65,
    }, netG);
  }

  // Malha horizontal da rede
  for (const frac of [0.28, 0.55, 0.8]) {
    const p0 = { x: farFoot.x, y: farFoot.y - farH * frac };
    const pm = { x: centerFoot.x, y: centerFoot.y - centerH * frac };
    const p1 = { x: nearFoot.x, y: nearFoot.y - nearH * frac };
    el("path", {
      d: `M${f(p0.x)},${f(p0.y)} Q${f(pm.x)},${f(pm.y)} ${f(p1.x)},${f(p1.y)}`,
      fill: "none",
      stroke: "rgba(255, 255, 255, 0.24)",
      "stroke-width": 0.6,
    }, netG);
  }

  // Fita central vertical
  el("line", {
    x1: f(centerFoot.x),
    y1: f(centerFoot.y),
    x2: f(midTop.x),
    y2: f(midTop.y),
    stroke: "rgba(255,255,255,0.75)",
    "stroke-width": 1.1,
  }, netG);

  // Fita branca superior da rede
  el("path", {
    d: `M${f(farTop.x)},${f(farTop.y)} Q${f(midTop.x)},${f(midTop.y)} ${f(nearTop.x)},${f(nearTop.y)}`,
    fill: "none",
    stroke: "#F8FAFC",
    "stroke-width": 2.2,
    "stroke-linecap": "round",
  }, netG);

  // Postes da rede (longe e perto)
  for (const [foot, top] of [
    [farFoot, farTop],
    [nearFoot, nearTop],
  ]) {
    el("line", {
      x1: f(foot.x),
      y1: f(foot.y + 1),
      x2: f(top.x),
      y2: f(top.y - 1),
      stroke: "#1E293B",
      "stroke-width": 3.4,
      "stroke-linecap": "round",
    }, netG);
    el("line", {
      x1: f(foot.x),
      y1: f(foot.y),
      x2: f(top.x),
      y2: f(top.y),
      stroke: "#CBD5E1",
      "stroke-width": 1.3,
      "stroke-linecap": "round",
    }, netG);
  }

  return netG;
}

function buildLedBoard(ledSvg, layout) {
  const { proj } = layout;
  const defs = el("defs", {}, ledSvg);

  const pL = projectPoint(proj, -PAD_X, FAR_V);
  const pR = projectPoint(proj, 1 + PAD_X, FAR_V);
  const hFar = boardHeightPx(proj, FAR_V);
  const boardTop = pL.y - hFar;
  const boardW = pR.x - pL.x;

  const clip = el("clipPath", { id: "tnLedClip" }, defs);
  el("rect", { x: f(pL.x), y: f(boardTop), width: f(boardW), height: f(hFar), rx: 1.5 }, clip);

  const g = el("g", { "clip-path": "url(#tnLedClip)" }, ledSvg);
  const bgRect = el("rect", {
    x: f(pL.x),
    y: f(boardTop),
    width: f(boardW),
    height: f(hFar),
    fill: PALETTE.brandPanel,
  }, g);

  el("line", {
    x1: f(pL.x),
    y1: f(boardTop + 0.8),
    x2: f(pR.x),
    y2: f(boardTop + 0.8),
    stroke: "rgba(255,255,255,0.28)",
    "stroke-width": 0.8,
  }, g);

  const scrollG = el("g", { class: "led-scroll" }, g);
  const labelNodes = [];
  const step = 112;
  const count = Math.ceil(boardW / step) + 3;
  const midY = boardTop + hFar * 0.68;
  for (let i = 0; i < count; i++) {
    const txt = el("text", {
      x: f(pL.x + i * step + 16),
      y: f(midY),
      class: "led-text",
      fill: i % 2 === 0 ? PALETTE.brandGlyphTop : PALETTE.brandGlyphBottom,
      "font-size": f(Math.max(8, hFar * 0.62)),
      "font-weight": 800,
    }, scrollG);
    txt.textContent = DEFAULT_BILLBOARD;
    labelNodes.push(txt);
  }

  el("rect", {
    x: f(pL.x),
    y: f(boardTop),
    width: f(boardW),
    height: f(hFar),
    fill: "none",
    stroke: "rgba(0,0,0,0.45)",
    "stroke-width": 1,
  }, ledSvg);

  return { bgRect, labelNodes, scrollG };
}

export class TennisStageSvg {
  constructor(backSvg, ledSvg, netSvg, surfaceName = "hard") {
    this.backSvg = backSvg;
    this.ledSvg = ledSvg;
    this.netSvg = netSvg;
    this.billboardText = DEFAULT_BILLBOARD;
    this.surface = Object.hasOwn(SURFACES, surfaceName) ? SURFACES[surfaceName] : SURFACES.hard;
    this.layout = createProjection(TENNIS_STAGE_W, TENNIS_STAGE_H);
    this.courtRefs = null;
    this.netGroup = null;
    this.led = null;
    this._renderAll();
  }

  _renderAll() {
    clearSvg(this.backSvg);
    clearSvg(this.ledSvg);
    clearSvg(this.netSvg);

    const defs = el("defs", {}, this.backSvg);
    buildStadium(this.backSvg, this.layout, defs);
    this.courtRefs = buildCourt(this.backSvg, this.layout, defs, this.surface);
    this.led = buildLedBoard(this.ledSvg, this.layout);
    this.netGroup = buildNet(this.netSvg, this.layout);
    this.setBillboardMode("default");
  }

  setSurface(surfaceName) {
    const next = Object.hasOwn(SURFACES, surfaceName) ? SURFACES[surfaceName] : SURFACES.hard;
    if (next.name === this.surface.name) return;
    this.surface = next;
    this._renderAll();
  }

  project(u, v) {
    return projectPoint(this.layout.proj, u, v);
  }

  projectPct(u, v) {
    const p = this.project(u, v);
    return {
      x: (p.x / TENNIS_STAGE_W) * 100,
      y: (p.y / TENNIS_STAGE_H) * 100,
    };
  }

  aspectAt(v) {
    return aspectAt(this.layout.proj, v);
  }

  // Realça a metade do sacador e a caixa de saque alvo (deuce = true -> direita do sacador)
  highlightServe(server, isDeuce) {
    if (!this.courtRefs) return;
    const { serveHalfPoly, serveBoxPoly, alleyV, svcLeftU, svcRightU } = this.courtRefs;
    const { proj } = this.layout;
    if (!server) {
      serveHalfPoly.setAttribute("opacity", "0");
      serveBoxPoly.setAttribute("opacity", "0");
      return;
    }

    const halfPts =
      server === "home"
        ? [projectPoint(proj, 0, 0), projectPoint(proj, 0.5, 0), projectPoint(proj, 0.5, 1), projectPoint(proj, 0, 1)]
        : [projectPoint(proj, 0.5, 0), projectPoint(proj, 1, 0), projectPoint(proj, 1, 1), projectPoint(proj, 0.5, 1)];
    serveHalfPoly.setAttribute("points", ptsStr(halfPts));
    serveHalfPoly.setAttribute("fill", server === "home" ? "var(--p1-color)" : "var(--p2-color)");
    serveHalfPoly.setAttribute("opacity", "0.14");

    // Caixa de saque diagonal:
    // Home (esquerda) em deuce saca de baixo (v~0.72) para a caixa superior direita (u: 0.5..svcRightU, v: alleyV..0.5)
    // Home (esquerda) em ad saca de cima (v~0.28) para a caixa inferior direita (u: 0.5..svcRightU, v: 0.5..1-alleyV)
    // Away (direita) em deuce saca de cima (v~0.28) para a caixa inferior esquerda (u: svcLeftU..0.5, v: 0.5..1-alleyV)
    // Away (direita) em ad saca de baixo (v~0.72) para a caixa superior esquerda (u: svcLeftU..0.5, v: alleyV..0.5)
    const u0 = server === "home" ? 0.5 : svcLeftU;
    const u1 = server === "home" ? svcRightU : 0.5;
    const targetTop = (server === "home") === Boolean(isDeuce);
    const v0 = targetTop ? alleyV : 0.5;
    const v1 = targetTop ? 0.5 : 1 - alleyV;

    const boxPts = [
      projectPoint(proj, u0, v0),
      projectPoint(proj, u1, v0),
      projectPoint(proj, u1, v1),
      projectPoint(proj, u0, v1),
    ];
    serveBoxPoly.setAttribute("points", ptsStr(boxPts));
    serveBoxPoly.setAttribute("opacity", "0.24");
  }

  shakeNet() {
    if (!this.netGroup) return;
    this.netGroup.classList.remove("net-shake");
    void this.netGroup.getBoundingClientRect();
    this.netGroup.classList.add("net-shake");
  }

  _safeHex(color, fallback) {
    if (typeof color !== "string") return fallback;
    const clean = color.trim().replace(/^#/, "");
    return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean}` : fallback;
  }

  setBillboardText(text) {
    const raw = typeof text === "string" ? text.trim().slice(0, 64) : "";
    const clean = raw || DEFAULT_BILLBOARD;
    this.billboardText = clean;
    if (!this.led) return;
    for (const node of this.led.labelNodes) {
      node.textContent = clean;
    }
  }

  setBillboardMode(mode = "default", opts = {}) {
    if (!this.led) return;
    const { bgRect, labelNodes } = this.led;
    let bg = PALETTE.brandPanel;
    let text = this.billboardText;
    let lightBg = false;

    if (mode === "ace") {
      bg = "#D8F032";
      text = "ACE!";
      lightBg = true;
    } else if (mode === "breakpoint") {
      bg = "#FFDF1B";
      text = opts.label || "BREAK POINT";
      lightBg = true;
    } else if (mode === "game" || mode === "set" || mode === "match") {
      bg = this._safeHex(opts.color, "#027B5B");
      text = opts.label || "GAME";
      lightBg = isLightColor(bg);
    } else if (mode === "fault") {
      bg = "#B91C1C";
      text = opts.label || "DUPLA FALTA";
    } else if (mode === "challenge") {
      bg = opts.accepted ? "#15803D" : "#B91C1C";
      text = opts.accepted ? "DESAFIO ACEITO" : "DESAFIO NEGADO";
    } else if (mode === "alert") {
      bg = "#1E293B";
      text = opts.label || "JOGO INTERROMPIDO";
    }

    bgRect.setAttribute("fill", bg);
    labelNodes.forEach((node, i) => {
      node.textContent = text;
      if (mode === "default") {
        node.setAttribute("fill", i % 2 === 0 ? PALETTE.brandGlyphTop : PALETTE.brandGlyphBottom);
      } else {
        node.setAttribute("fill", lightBg ? PALETTE.escuroContraste : "#FFFFFF");
      }
    });
  }
}
