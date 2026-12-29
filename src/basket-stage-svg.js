// Pure vector basketball stage (SVG + CSS), zero canvas and zero per-frame JS loops.
// Renders a 2.5D parquet wood court, 3-sided curved LED billboard, glass backboards,
// red rims with nets, and a 3D basketball.

const SVG_NS = "http://www.w3.org/2000/svg";

export const BASKET_STAGE_W = 640;
export const BASKET_STAGE_H = 224;

// Normalized court coordinates (0..1 on X left-to-right, 0..1 on Y far-to-near)
export const BASKET_HOOP_U = { home: 0.942, away: 0.058 };
export const BASKET_FT_U = { home: 0.793, away: 0.207 };
export const BASKET_MISS_BOUNCE = {
  home: { u: 0.855, v: 0.34 },
  away: { u: 0.145, v: 0.34 },
};

const PALETTE = {
  woodBase: "#BE9B6B",
  woodPlanks: ["#C6A577", "#B89362", "#C19F70", "#B18B5B", "#CAA97B", "#B59060"],
  woodOuterA: "#8E6F47",
  woodOuterB: "#82643E",
  paintFill: "rgba(92, 56, 28, 0.24)",
  line: "rgba(244, 239, 228, 0.92)",
  arenaBg: "#11141B",
  arenaTop: "#090C11",
  floorEdge: "#1A1511",
  brandPanel: "#027B5B",
  brandGlyphTop: "#FFFFFF",
  brandGlyphBottom: "#F9DC1C",
  rim: "#D93025",
  rimDark: "#8F1D16",
  net: "rgba(245, 247, 250, 0.88)",
  escuroContraste: "#111318",
  varAzul: "#1D4ED8",
};

// Proportional FIBA/NBA court dimensions: 28m x 15m
const COURT_L = 28;
const COURT_W = 15;
const CAM = { anguloGraus: 23, distM: 58 };
const QT = 0.915;
const PAD_X = 0.062;
const FAR_V = -0.08;
const NEAR_V = 1.05;
const BOARD_H_M = 1.1;
const DEFAULT_BILLBOARD = "LIVE";

function hexToRgb(hex) {
  const clean = (hex || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return [227, 6, 19];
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

  const bFromW = Math.round(stageW * QT);
  const hUnit = (halfW / COURT_L) * Math.sin(rad) * (1 + ratio) * 1.48;
  const maxBFromH = Math.round((stageH * 0.72) / hUnit);
  const b = Math.min(bFromW, maxBFromH);
  const a = Math.round(b * ratio);
  const h = Math.round(b * hUnit);

  const topSpace = Math.max(46, Math.round(stageH - h - 16));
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
  return meters * pxPerMeterX(proj, v) * 0.9;
}

function aspectAt(proj, v) {
  return pxPerMeterY(proj, v) / pxPerMeterX(proj, v);
}

function boardHeightPx(proj, v) {
  return Math.max(10, pxPerMeterZ(proj, v, BOARD_H_M));
}

function ptsStr(pts) {
  return pts.map((p) => `${f(p.x)},${f(p.y)}`).join(" ");
}

function quadD(pts) {
  return `M${f(pts[0].x)},${f(pts[0].y)} L${f(pts[1].x)},${f(pts[1].y)} L${f(pts[2].x)},${f(pts[2].y)} L${f(pts[3].x)},${f(pts[3].y)} Z`;
}

function polylineD(pts, closed = false) {
  if (!pts.length) return "";
  const segs = pts.map((p, i) => `${i === 0 ? "M" : "L"}${f(p.x)},${f(p.y)}`);
  return closed ? `${segs.join(" ")} Z` : segs.join(" ");
}

function sampleCircle(proj, cuM, cvM, radiusM, startAng = 0, endAng = Math.PI * 2, steps = 32) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const ang = startAng + ((endAng - startAng) * i) / steps;
    const u = (cuM + Math.cos(ang) * radiusM) / COURT_L;
    const v = (cvM + Math.sin(ang) * radiusM) / COURT_W;
    pts.push(projectPoint(proj, u, v));
  }
  return pts;
}

function buildArenaStands(svg, layout, defs) {
  const { W, H, proj, yArqBase } = layout;
  addStops(el("linearGradient", { id: "bkStandsGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [
    ["0%", PALETTE.arenaTop],
    ["100%", PALETTE.arenaBg],
  ]);
  addStops(el("linearGradient", { id: "bkFloorGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [
    ["0%", "#16120F"],
    ["45%", "#231B14"],
    ["100%", "#14100D"],
  ]);

  // Fundo completo da arena
  el("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#bkFloorGrad)" }, svg);
  el("rect", { x: 0, y: 0, width: W, height: f(yArqBase + 6), fill: "url(#bkStandsGrad)" }, svg);

  // Degraus sutis da arquibancada indoor
  const standG = el("g", { opacity: 0.45 }, svg);
  for (let i = 0; i < 5; i++) {
    const y = 6 + i * ((yArqBase - 8) / 5);
    el("line", { x1: 0, y1: f(y), x2: W, y2: f(y), stroke: "#2A3242", "stroke-width": 1 }, standG);
  }
  // Pontos de torcida sutis (metade casa esquerda, visitante direita)
  const crowdG = el("g", { opacity: 0.34 }, svg);
  for (let r = 0; r < 4; r++) {
    const y = 8 + r * Math.max(6, (yArqBase - 14) / 4);
    for (let x = 14; x < W - 14; x += 18) {
      const isHome = x < proj.cx;
      const fill = (x + r * 7) % 3 === 0 ? "#cbd5e1" : isHome ? "var(--home-color)" : "var(--away-color)";
      el("rect", { x: f(x), y: f(y), width: 3.5, height: 2.2, rx: 0.8, fill }, crowdG);
    }
  }
  // Faixas sutis das cores dos times na mureta
  el("rect", { x: 0, y: f(yArqBase - 2), width: f(proj.cx), height: 2.2, fill: "var(--home-color)", opacity: 0.55 }, svg);
  el("rect", { x: f(proj.cx), y: f(yArqBase - 2), width: f(W - proj.cx), height: 2.2, fill: "var(--away-color)", opacity: 0.55 }, svg);
}

function buildCourtFloor(svg, layout, defs) {
  const { proj, apron, court } = layout;

  const apronClip = el("clipPath", { id: "bkApronClip" }, defs);
  el("polygon", { points: ptsStr(apron) }, apronClip);
  const courtClip = el("clipPath", { id: "bkCourtClip" }, defs);
  el("polygon", { points: ptsStr(court) }, courtClip);

  // Brilho de verniz da quadra indoor + vinheta periférica
  addStops(el("radialGradient", { id: "bkArenaLight", cx: "50%", cy: "48%", r: "58%" }, defs), [
    ["0%", "#FFF5DF", 0.19],
    ["55%", "#FFF0D0", 0.06],
    ["100%", "#000000", 0.24],
  ]);
  addStops(el("linearGradient", { id: "bkGlossGrad", x1: 0, y1: 0, x2: 1, y2: 1 }, defs), [
    ["20%", "#FFFFFF", 0],
    ["46%", "#FFFFFF", 0.08],
    ["54%", "#FFFFFF", 0.11],
    ["74%", "#FFFFFF", 0],
  ]);

  // Borda externa da quadra (apron mais escuro em madeira/vinil)
  el("path", { d: quadD(apron), fill: PALETTE.woodOuterA }, svg);
  const apronBand = el("g", { "clip-path": "url(#bkApronClip)" }, svg);
  el("path", { d: quadD([
    projectPoint(proj, -PAD_X, 0),
    projectPoint(proj, 1 + PAD_X, 0),
    projectPoint(proj, 1 + PAD_X, 1),
    projectPoint(proj, -PAD_X, 1),
  ]), fill: PALETTE.woodOuterB, opacity: 0.55 }, apronBand);

  // Main parquet wood surface (alternating horizontal planks)
  el("path", { d: quadD(court), fill: PALETTE.woodBase }, svg);
  const planksG = el("g", { "clip-path": "url(#bkCourtClip)" }, svg);
  const rows = 14;
  for (let r = 0; r < rows; r++) {
    const v0 = r / rows;
    const v1 = (r + 1) / rows;
    // 5 tábuas por linha com deslocamento alternado para efeito parquet autêntico
    const offset = ((r * 37) % 100) / 500;
    const cols = 5;
    for (let c = -1; c <= cols; c++) {
      const u0 = Math.max(0, c / cols + offset);
      const u1 = Math.min(1, (c + 1) / cols + offset);
      if (u1 <= u0) continue;
      const color = PALETTE.woodPlanks[(r * 3 + c + 6) % PALETTE.woodPlanks.length];
      const quad = [
        projectPoint(proj, u0, v0),
        projectPoint(proj, u1, v0),
        projectPoint(proj, u1, v1),
        projectPoint(proj, u0, v1),
      ];
      el("path", {
        d: quadD(quad),
        fill: color,
        stroke: "rgba(92, 64, 34, 0.18)",
        "stroke-width": 0.45,
      }, planksG);
    }
  }

  // Garrafões pintados com leve destaque de cor dos times (esquerda = casa defende, direita = visitante defende)
  const keyLenU = 5.8 / COURT_L;
  const keyHalfV = 2.45 / COURT_W;
  const leftKey = [
    projectPoint(proj, 0, 0.5 - keyHalfV),
    projectPoint(proj, keyLenU, 0.5 - keyHalfV),
    projectPoint(proj, keyLenU, 0.5 + keyHalfV),
    projectPoint(proj, 0, 0.5 + keyHalfV),
  ];
  const rightKey = [
    projectPoint(proj, 1 - keyLenU, 0.5 - keyHalfV),
    projectPoint(proj, 1, 0.5 - keyHalfV),
    projectPoint(proj, 1, 0.5 + keyHalfV),
    projectPoint(proj, 1 - keyLenU, 0.5 + keyHalfV),
  ];
  el("path", { d: quadD(leftKey), fill: PALETTE.paintFill }, planksG);
  el("path", { d: quadD(rightKey), fill: PALETTE.paintFill }, planksG);
  el("path", { d: quadD(leftKey), fill: "var(--home-color)", opacity: 0.14 }, planksG);
  el("path", { d: quadD(rightKey), fill: "var(--away-color)", opacity: 0.14 }, planksG);

  // Círculo central com anel sutil
  const centerOuter = sampleCircle(proj, COURT_L / 2, COURT_W / 2, 1.8, 0, Math.PI * 2, 32);
  el("path", { d: polylineD(centerOuter, true), fill: "rgba(18, 22, 29, 0.16)" }, planksG);

  // Reflexo da arena e brilho diagonal do verniz
  el("path", { d: quadD(apron), fill: "url(#bkArenaLight)" }, svg);
  el("path", { d: quadD(court), fill: "url(#bkGlossGrad)" }, planksG);
}

function buildCourtLines(svg, layout) {
  const { proj, court } = layout;
  const linesG = el("g", {
    fill: "none",
    stroke: PALETTE.line,
    "stroke-width": 1.35,
    "stroke-linecap": "round",
    "stroke-linejoin": "round",
  }, svg);

  // Contorno da quadra
  el("path", { d: quadD(court) }, linesG);

  // Linha de meio-campo e círculo central
  const midTop = projectPoint(proj, 0.5, 0);
  const midBot = projectPoint(proj, 0.5, 1);
  el("line", { x1: f(midTop.x), y1: f(midTop.y), x2: f(midBot.x), y2: f(midBot.y) }, linesG);
  el("path", { d: polylineD(sampleCircle(proj, COURT_L / 2, COURT_W / 2, 1.8, 0, Math.PI * 2, 32), true) }, linesG);
  el("path", { d: polylineD(sampleCircle(proj, COURT_L / 2, COURT_W / 2, 0.45, 0, Math.PI * 2, 16), true), "stroke-width": 1 }, linesG);

  // Garrafões, círculos de lance livre, semicírculos restritos e arcos de 3 pontos (ambos os lados)
  const keyLenM = 5.8;
  const keyHalfM = 2.45;
  const ftRadiusM = 1.8;
  const hoopOffsetM = 1.575;
  const threeRadiusM = 6.75;
  const cornerDistM = 0.9; // distância das laterais na reta de 3pt
  const cornerYTop = cornerDistM;
  const cornerYBot = COURT_W - cornerDistM;
  const dyCorner = COURT_W / 2 - cornerDistM;
  const dxCorner = Math.sqrt(Math.max(0.1, threeRadiusM * threeRadiusM - dyCorner * dyCorner));
  const arcAng = Math.atan2(dyCorner, dxCorner);

  for (const side of [-1, 1]) {
    const isLeft = side < 0;
    const baseX = isLeft ? 0 : COURT_L;
    const dir = isLeft ? 1 : -1;
    const keyEdgeX = baseX + dir * keyLenM;
    const hoopX = baseX + dir * hoopOffsetM;

    // Retângulo do garrafão
    const kPts = [
      projectPoint(proj, baseX / COURT_L, (COURT_W / 2 - keyHalfM) / COURT_W),
      projectPoint(proj, keyEdgeX / COURT_L, (COURT_W / 2 - keyHalfM) / COURT_W),
      projectPoint(proj, keyEdgeX / COURT_L, (COURT_W / 2 + keyHalfM) / COURT_W),
      projectPoint(proj, baseX / COURT_L, (COURT_W / 2 + keyHalfM) / COURT_W),
    ];
    el("path", { d: quadD(kPts) }, linesG);

    // Semicírculo externo do lance livre
    const ftOutStart = isLeft ? -Math.PI / 2 : Math.PI / 2;
    const ftOutEnd = isLeft ? Math.PI / 2 : (Math.PI * 3) / 2;
    el("path", { d: polylineD(sampleCircle(proj, keyEdgeX, COURT_W / 2, ftRadiusM, ftOutStart, ftOutEnd, 20)) }, linesG);

    // Semicírculo interno tracejado do lance livre
    const ftInStart = isLeft ? Math.PI / 2 : -Math.PI / 2;
    const ftInEnd = isLeft ? (Math.PI * 3) / 2 : Math.PI / 2;
    el("path", {
      d: polylineD(sampleCircle(proj, keyEdgeX, COURT_W / 2, ftRadiusM, ftInStart, ftInEnd, 18)),
      "stroke-dasharray": "3 3",
      opacity: 0.72,
    }, linesG);

    // Arco de área restrita sob a cesta
    el("path", {
      d: polylineD(sampleCircle(proj, hoopX, COURT_W / 2, 1.25, ftOutStart, ftOutEnd, 14)),
      "stroke-width": 1.05,
      opacity: 0.85,
    }, linesG);

    // Linha de 3 pontos (retas de canto + arco)
    const straightEndX = hoopX + dir * dxCorner;
    const pTop0 = projectPoint(proj, baseX / COURT_L, cornerYTop / COURT_W);
    const pTop1 = projectPoint(proj, straightEndX / COURT_L, cornerYTop / COURT_W);
    const pBot0 = projectPoint(proj, baseX / COURT_L, cornerYBot / COURT_W);
    const pBot1 = projectPoint(proj, straightEndX / COURT_L, cornerYBot / COURT_W);
    const arcPts = isLeft
      ? sampleCircle(proj, hoopX, COURT_W / 2, threeRadiusM, -arcAng, arcAng, 28)
      : sampleCircle(proj, hoopX, COURT_W / 2, threeRadiusM, Math.PI - arcAng, Math.PI + arcAng, 28);
    el("path", {
      d: `${polylineD([pTop0, pTop1])} ${polylineD(arcPts)} ${polylineD([pBot1, pBot0])}`,
    }, linesG);
  }
}

function buildHoop(svg, layout, isRight) {
  const { proj } = layout;
  const baseU = isRight ? 1.012 : -0.012;
  const boardU = isRight ? 0.968 : 0.032;
  const rimU = isRight ? BASKET_HOOP_U.home : BASKET_HOOP_U.away;
  const midV = 0.5;

  const g = el("g", { class: isRight ? "hoop-group hoop-right" : "hoop-group hoop-left" }, svg);

  // Sombra da cesta na madeira
  const shadowPt = projectPoint(proj, rimU, midV + 0.04);
  el("ellipse", {
    cx: f(shadowPt.x),
    cy: f(shadowPt.y),
    rx: 9,
    ry: 3.4,
    fill: "rgba(0, 0, 0, 0.28)",
  }, g);

  const zPole = pxPerMeterZ(proj, midV, 3.05);
  const zBoardBot = pxPerMeterZ(proj, midV, 2.75);
  const zBoardTop = pxPerMeterZ(proj, midV, 3.8);

  const baseGnd = projectPoint(proj, baseU, midV);
  const boardTopFar = projectPoint(proj, boardU, midV - 0.068);
  const boardTopNear = projectPoint(proj, boardU, midV + 0.068);
  const rimCenter = projectPoint(proj, rimU, midV);
  const rimY = rimCenter.y - zPole * 0.62;

  // Braço metálico vermelho de sustentação da tabela
  const armBaseX = isRight ? baseGnd.x + 10 : baseGnd.x - 10;
  el("line", {
    x1: f(armBaseX),
    y1: f(rimY + 1),
    x2: f(rimCenter.x + (isRight ? 7 : -7)),
    y2: f(rimY + 1),
    stroke: PALETTE.rimDark,
    "stroke-width": 4.2,
    "stroke-linecap": "round",
  }, g);
  el("line", {
    x1: f(armBaseX),
    y1: f(rimY),
    x2: f(rimCenter.x + (isRight ? 7 : -7)),
    y2: f(rimY),
    stroke: PALETTE.rim,
    "stroke-width": 2.4,
    "stroke-linecap": "round",
  }, g);

  // Tabela de acrílico/vidro em perspectiva
  const boardQuad = [
    { x: boardTopFar.x, y: boardTopFar.y - zBoardTop * 0.62 },
    { x: boardTopNear.x, y: boardTopNear.y - zBoardTop * 0.62 },
    { x: boardTopNear.x, y: boardTopNear.y - zBoardBot * 0.62 },
    { x: boardTopFar.x, y: boardTopFar.y - zBoardBot * 0.62 },
  ];
  el("path", {
    d: quadD(boardQuad),
    fill: "rgba(220, 236, 250, 0.26)",
    stroke: "#E6ECF2",
    "stroke-width": 1.35,
  }, g);

  // Retângulo interno de mira na tabela
  const sqFar = projectPoint(proj, boardU, midV - 0.026);
  const sqNear = projectPoint(proj, boardU, midV + 0.026);
  const sqTop = pxPerMeterZ(proj, midV, 3.42) * 0.62;
  const sqBot = pxPerMeterZ(proj, midV, 2.95) * 0.62;
  el("path", {
    d: quadD([
      { x: sqFar.x, y: sqFar.y - sqTop },
      { x: sqNear.x, y: sqNear.y - sqTop },
      { x: sqNear.x, y: sqNear.y - sqBot },
      { x: sqFar.x, y: sqFar.y - sqBot },
    ]),
    fill: "none",
    stroke: "rgba(255,255,255,0.75)",
    "stroke-width": 0.9,
  }, g);

  // Rede branca (animada com classe .swish na cesta convertida)
  const netG = el("g", {
    class: "hoop-net",
    "transform-origin": `${f(rimCenter.x)}px ${f(rimY)}px`,
  }, g);
  const rx = 8.4;
  const ry = 4.6;
  const netH = 12.5;
  el("path", {
    d: `M${f(rimCenter.x - rx)},${f(rimY)} L${f(rimCenter.x - rx * 0.58)},${f(rimY + netH)} Q${f(rimCenter.x)},${f(rimY + netH + 2.5)} ${f(rimCenter.x + rx * 0.58)},${f(rimY + netH)} L${f(rimCenter.x + rx)},${f(rimY)} Z`,
    fill: "rgba(255,255,255,0.16)",
    stroke: PALETTE.net,
    "stroke-width": 0.75,
  }, netG);
  // Malha cruzada da rede
  for (let i = -2; i <= 2; i++) {
    const xTop = rimCenter.x + (i / 2.6) * rx;
    const xBot = rimCenter.x + (i / 3.4) * rx * 0.7;
    el("line", {
      x1: f(xTop),
      y1: f(rimY + 1),
      x2: f(xBot),
      y2: f(rimY + netH),
      stroke: PALETTE.net,
      "stroke-width": 0.6,
      opacity: 0.85,
    }, netG);
  }
  el("path", {
    d: `M${f(rimCenter.x - rx * 0.84)},${f(rimY + netH * 0.42)} Q${f(rimCenter.x)},${f(rimY + netH * 0.58)} ${f(rimCenter.x + rx * 0.84)},${f(rimY + netH * 0.42)}`,
    fill: "none",
    stroke: PALETTE.net,
    "stroke-width": 0.65,
  }, netG);

  // Aro vermelho 3D
  el("ellipse", {
    cx: f(rimCenter.x),
    cy: f(rimY),
    rx: f(rx),
    ry: f(ry),
    fill: "none",
    stroke: PALETTE.rimDark,
    "stroke-width": 2.6,
  }, g);
  el("ellipse", {
    cx: f(rimCenter.x),
    cy: f(rimY - 0.5),
    rx: f(rx),
    ry: f(ry),
    fill: "none",
    stroke: PALETTE.rim,
    "stroke-width": 1.65,
  }, g);

  return { group: g, net: netG, rimX: rimCenter.x, rimY };
}

function buildLedBoard(ledSvg, layout) {
  const { proj } = layout;
  const defs = el("defs", {}, ledSvg);

  const pL = projectPoint(proj, -PAD_X, FAR_V);
  const pR = projectPoint(proj, 1 + PAD_X, FAR_V);
  const hFar = boardHeightPx(proj, FAR_V);
  const boardTop = pL.y - hFar;
  const boardW = pR.x - pL.x;

  const clip = el("clipPath", { id: "bkLedClip" }, defs);
  el("rect", { x: f(pL.x), y: f(boardTop), width: f(boardW), height: f(hFar), rx: 1.5 }, clip);

  const g = el("g", { "clip-path": "url(#bkLedClip)" }, ledSvg);
  const bgRect = el("rect", {
    x: f(pL.x),
    y: f(boardTop),
    width: f(boardW),
    height: f(hFar),
    fill: PALETTE.brandPanel,
  }, g);

  // Brilho LED superior e borda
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

  // Moldura externa do painel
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

export class BasketStageSvg {
  constructor(backSvg, ledSvg, hoopsSvg) {
    this.backSvg = backSvg;
    this.ledSvg = ledSvg;
    this.hoopsSvg = hoopsSvg;
    this.billboardText = DEFAULT_BILLBOARD;
    this.layout = createProjection(BASKET_STAGE_W, BASKET_STAGE_H);
    this.hoops = { left: null, right: null };
    this.led = null;
    this._renderAll();
  }

  _renderAll() {
    clearSvg(this.backSvg);
    clearSvg(this.ledSvg);
    clearSvg(this.hoopsSvg);

    const defs = el("defs", {}, this.backSvg);
    buildArenaStands(this.backSvg, this.layout, defs);
    buildCourtFloor(this.backSvg, this.layout, defs);
    buildCourtLines(this.backSvg, this.layout);

    this.led = buildLedBoard(this.ledSvg, this.layout);
    this.hoops.left = buildHoop(this.hoopsSvg, this.layout, false);
    this.hoops.right = buildHoop(this.hoopsSvg, this.layout, true);
    this.setBillboardMode("default");
  }

  resize() {
    // ViewBox fixo 640x224 escala vetorialmente sem precisar reconstruir o DOM.
  }

  project(u, v) {
    return projectPoint(this.layout.proj, u, v);
  }

  projectPct(u, v) {
    const p = this.project(u, v);
    return {
      x: (p.x / BASKET_STAGE_W) * 100,
      y: (p.y / BASKET_STAGE_H) * 100,
    };
  }

  hoopRimPct(team) {
    const h = team === "away" ? this.hoops.left : this.hoops.right;
    if (!h) return this.projectPct(team === "away" ? BASKET_HOOP_U.away : BASKET_HOOP_U.home, 0.5);
    return {
      x: (h.rimX / BASKET_STAGE_W) * 100,
      y: (h.rimY / BASKET_STAGE_H) * 100,
    };
  }

  aspectAt(v) {
    return aspectAt(this.layout.proj, v);
  }

  swishNet(team) {
    const h = team === "away" ? this.hoops.left : this.hoops.right;
    if (!h?.net) return;
    h.net.classList.remove("swish");
    void h.net.getBoundingClientRect();
    h.net.classList.add("swish");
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

    if (mode === "score") {
      bg = this._safeHex(opts.color, "#E30613");
      text = opts.label || "CESTA!";
      lightBg = isLightColor(bg);
    } else if (mode === "timeout") {
      bg = this._safeHex(opts.color, "#1E293B");
      text = "PEDIDO DE TEMPO";
      lightBg = isLightColor(bg);
    } else if (mode === "foul") {
      bg = "#B91C1C";
      text = opts.label || "FALTA";
    } else if (mode === "review") {
      bg = PALETTE.varAzul;
      text = "REVISÃO DE VÍDEO";
    } else if (mode === "phase") {
      bg = "#1E2532";
      text = opts.label || "INTERVALO";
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
