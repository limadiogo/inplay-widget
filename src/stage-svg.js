// Pure vector soccer stage (SVG + CSS), zero canvas and zero per-frame JS loops.
// Renders a 12-stripe grass pitch, 3D goals with nets, a 3-sided curved LED billboard
// (animated via CSS), and an inline SVG 3D soccer ball with pentagon panels.

const SVG_NS = "http://www.w3.org/2000/svg";

export const STAGE_W = 640;
export const STAGE_H = 224;

export const PALETTE = {
  gramaA: "#339646",
  gramaB: "#2C883D",
  gramaForaA: "#226330",
  gramaForaB: "#1D572A",
  linha: "rgba(226,230,235,0.92)",
  arquibancada: "#10161D",
  arqTopo: "#090D12",
  pisoTopo: "#172A1C",
  pista: "#111E14",
  baseCaixa: "#0D1710",
  brandPanel: "#027B5B",
  brandGlyphTop: "#FFFFFF",
  brandGlyphBottom: "#F9DC1C",
  cartaoAmarelo: "#F2C230",
  cartaoVermelho: "#D8232A",
  escuroContraste: "#111318",
  varAzul: "#1D4ED8",
};

const CAM = { anguloGraus: 20, distM: 170, compM: 80 };
const KT = 0.88;
const QT = 0.935;
const HALF_W = 34;

const PAD_X = 0.06;
const FAR_V = -0.055;
const NEAR_V = 1.035;
const STANDS_NEAR_V = 1.07;
const BOARD_H_M = 3.2;
const CURVE_START_V = FAR_V + 5 / 68;
const CURVE_STEPS = 12;

// FIFA pitch dimensions (meters)
const CIRCLE_R = 9.15;
const PEN_BOX_X = 16.5;
const PEN_BOX_W = 40.32;
const GOAL_BOX_X = 5.5;
const GOAL_BOX_W = 18.32;
const GOAL_W = 7.32;
const GOAL_H = 2.44 * 1.2;
const GOAL_D = 2.5;
const GOAL_BACK_RATIO = 0.8;
const FLAG_H = 1.5;
const PEN_ARC_ANGLE = Math.acos(5.5 / CIRCLE_R);

const DEFAULT_BILLBOARD = "LIVE";
const FLOODLIGHTS = [
  [0.2, 0.24],
  [0.8, 0.24],
  [0.2, 0.76],
  [0.8, 0.76],
];

// --- Utilitários de cor e SVG ---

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

function lerp(a, b, t) {
  return a + (b - a) * t;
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

// --- Projeção 2.5D idêntica ao palco original ---

function createProjection(stageW, stageH) {
  const rad = (CAM.anguloGraus * Math.PI) / 180;
  const t = HALF_W * Math.cos(rad);
  const ratio = (CAM.distM - t) / (CAM.distM + t);

  const bFromW = Math.round(stageW * QT);
  const hUnit = (HALF_W / CAM.compM) * Math.sin(rad) * (1 + ratio);
  const maxBFromH = Math.round((stageH * 0.72) / hUnit);
  const b = Math.min(bFromW, maxBFromH);
  const a = Math.round(b * ratio);
  const h = Math.round(b * hUnit);

  const topSpace = Math.max(46, Math.round(stageH - h - 18));
  const proj = { a, b, h, r: ratio, y0: topSpace, cx: stageW / 2, compM: CAM.compM };

  const yPlacaBase = projectPoint(proj, 0, FAR_V).y;
  const altPlacaLonge = boardHeightPx(proj, FAR_V);
  const yArqBase = yPlacaBase - altPlacaLonge;
  const yArqTopo = Math.max(0, yArqBase - Math.round(stageH * 0.19));
  const yPerto = projectPoint(proj, 0, STANDS_NEAR_V).y;

  const grama = [
    projectPoint(proj, -PAD_X, FAR_V),
    projectPoint(proj, 1 + PAD_X, FAR_V),
    projectPoint(proj, 1 + PAD_X, NEAR_V),
    projectPoint(proj, -PAD_X, NEAR_V),
  ];
  const campo = [
    projectPoint(proj, 0, 0),
    projectPoint(proj, 1, 0),
    projectPoint(proj, 1, 1),
    projectPoint(proj, 0, 1),
  ];

  return { W: stageW, H: stageH, proj, yPlacaBase, altPlacaLonge, yArqBase, yArqTopo, yPerto, grama, campo };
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
  return (proj.a + (proj.b - proj.a) * persp(proj, v)) / proj.compM;
}

function pxPerMeterY(proj, v) {
  const d = proj.b - (proj.b - proj.a) * v;
  return (proj.h * proj.a * proj.b) / (d * d) / 68;
}

function pxPerMeterZ(proj, v, meters) {
  return meters * pxPerMeterX(proj, v) * KT;
}

function aspectAt(proj, v) {
  return pxPerMeterY(proj, v) / pxPerMeterX(proj, v);
}

function uMeters(proj, meters) {
  return meters / proj.compM;
}

function vMeters(meters) {
  return meters / 68;
}

function boardHeightPx(proj, v) {
  return Math.max(9, pxPerMeterZ(proj, v, BOARD_H_M));
}

function curvePoint(compM, side, angle) {
  const cxM = side < 0 ? -PAD_X * compM + 5 : (1 + PAD_X) * compM - 5;
  const cyM = FAR_V * 68 + 5;
  return {
    u: (cxM + 5 * Math.cos(angle)) / compM,
    v: (cyM + 5 * Math.sin(angle)) / 68,
  };
}

function ptsStr(pts) {
  return pts.map((p) => `${f(p.x)},${f(p.y)}`).join(" ");
}

function quadD(pts) {
  return `M${f(pts[0].x)},${f(pts[0].y)} L${f(pts[1].x)},${f(pts[1].y)} L${f(pts[2].x)},${f(pts[2].y)} L${f(pts[3].x)},${f(pts[3].y)} Z`;
}

// --- Construção das camadas vetoriais ---

function buildCrowdPattern(defs, id, priVar, secVar) {
  const pat = el("pattern", { id, width: 42, height: 12, patternUnits: "userSpaceOnUse" }, defs);
  const dots = [
    [2, 1.1, priVar, 0.72],
    [6, 1.3, secVar, 0.48],
    [10, 1.0, priVar, 0.62],
    [14, 1.4, "#cbd5e1", 0.34],
    [18, 1.1, priVar, 0.78],
    [22, 1.2, secVar, 0.52],
    [26, 1.0, priVar, 0.66],
    [30, 1.3, "#ffe9b0", 0.42],
    [34, 1.1, priVar, 0.74],
    [38, 1.2, secVar, 0.46],
    [4, 4.3, secVar, 0.45],
    [8, 4.1, priVar, 0.76],
    [12, 4.4, priVar, 0.6],
    [16, 4.2, "#94a3b8", 0.36],
    [20, 4.1, secVar, 0.54],
    [24, 4.3, priVar, 0.72],
    [28, 4.2, priVar, 0.62],
    [32, 4.4, secVar, 0.44],
    [36, 4.1, "#e2e8f0", 0.35],
    [40, 4.3, priVar, 0.7],
    [1, 7.4, priVar, 0.68],
    [5, 7.2, "#ffe9b0", 0.38],
    [9, 7.3, secVar, 0.5],
    [13, 7.1, priVar, 0.8],
    [17, 7.4, priVar, 0.64],
    [21, 7.2, "#cbd5e1", 0.36],
    [25, 7.3, priVar, 0.75],
    [29, 7.1, secVar, 0.48],
    [33, 7.4, priVar, 0.68],
    [37, 7.2, priVar, 0.78],
    [3, 10.2, priVar, 0.74],
    [7, 10.3, secVar, 0.5],
    [11, 10.1, priVar, 0.65],
    [15, 10.3, priVar, 0.78],
    [19, 10.2, "#94a3b8", 0.36],
    [23, 10.1, secVar, 0.48],
    [27, 10.3, priVar, 0.72],
    [31, 10.2, priVar, 0.64],
    [35, 10.1, "#e2e8f0", 0.38],
    [39, 10.3, priVar, 0.76],
  ];
  for (const [dx, dy, fill, opacity] of dots) {
    el("rect", { x: dx, y: dy, width: 2.2, height: 1.9, rx: 0.6, fill, opacity }, pat);
  }
}

function buildDefs(svg, layout) {
  const { W, H, proj, yArqTopo, yArqBase, altPlacaLonge, yPlacaBase, grama, campo } = layout;
  const defs = el("defs", {}, svg);

  // Circular stands and dark green surround
  addStops(el("linearGradient", { id: "standsGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [
    ["0%", PALETTE.arqTopo],
    ["100%", PALETTE.arquibancada],
  ]);
  addStops(el("linearGradient", { id: "roofShadowGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [
    ["0%", "#000000", 0.52],
    ["60%", "#000000", 0.14],
    ["100%", "#000000", 0],
  ]);
  addStops(el("linearGradient", { id: "floorGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs), [
    ["0%", "#121E15"],
    ["28%", PALETTE.pisoTopo],
    ["82%", "#17291B"],
    ["100%", PALETTE.pista],
  ]);

  // Padrões leves de torcida divididos meio a meio (esquerda = mandante, direita = visitante)
  buildCrowdPattern(defs, "crowdHomePat", "var(--crowd-h1)", "var(--crowd-h2)");
  buildCrowdPattern(defs, "crowdAwayPat", "var(--crowd-a1)", "var(--crowd-a2)");

  // Geometria das 3 arquibancadas retas (central + trás da trave esquerda + trás da trave direita)
  const leftFarPt = projectPoint(proj, -PAD_X, FAR_V);
  const rightFarPt = projectPoint(proj, 1 + PAD_X, FAR_V);
  const leftNearPt = projectPoint(proj, -PAD_X, STANDS_NEAR_V);
  const rightNearPt = projectPoint(proj, 1 + PAD_X, STANDS_NEAR_V);

  const yBackWall = Math.max(24, yArqBase - 4);
  const cBL = { x: leftFarPt.x - 4, y: yBackWall };
  const cBR = { x: rightFarPt.x + 4, y: yBackWall };
  const cTL = { x: Math.max(8, cBL.x - 24), y: 0 };
  const cTR = { x: Math.min(W - 8, cBR.x + 24), y: 0 };
  const lNear = { x: leftNearPt.x - 10, y: leftNearPt.y - boardHeightPx(proj, STANDS_NEAR_V) - 4 };
  const rNear = { x: rightNearPt.x + 10, y: rightNearPt.y - boardHeightPx(proj, STANDS_NEAR_V) - 4 };

  const standCenterPts = [cTL, cTR, cBR, cBL];
  const standLeftPts = [{ x: 0, y: 0 }, cTL, cBL, lNear, { x: 0, y: Math.min(H, lNear.y) }];
  const standRightPts = [cTR, { x: W, y: 0 }, { x: W, y: Math.min(H, rNear.y) }, rNear, cBR];

  const centerClip = el("clipPath", { id: "standCenterClip" }, defs);
  el("polygon", { points: ptsStr(standCenterPts) }, centerClip);
  const leftStandClip = el("clipPath", { id: "standLeftClip" }, defs);
  el("polygon", { points: ptsStr(standLeftPts) }, leftStandClip);
  const rightStandClip = el("clipPath", { id: "standRightClip" }, defs);
  el("polygon", { points: ptsStr(standRightPts) }, rightStandClip);

  const leftHalfClip = el("clipPath", { id: "standsLeftClip" }, defs);
  el("rect", { x: 0, y: 0, width: f(proj.cx), height: H }, leftHalfClip);
  const rightHalfClip = el("clipPath", { id: "standsRightClip" }, defs);
  el("rect", { x: f(proj.cx), y: 0, width: f(W - proj.cx), height: H }, rightHalfClip);

  // Textura sutil de grama em padrão vetorial mínimo
  const turfPat = el("pattern", { id: "turfPat", width: 10, height: 10, patternUnits: "userSpaceOnUse" }, defs);
  el("rect", { x: 1, y: 2, width: 2, height: 1, fill: "#ffffff", opacity: 0.03 }, turfPat);
  el("rect", { x: 6, y: 7, width: 2, height: 1, fill: "#000000", opacity: 0.04 }, turfPat);
  el("rect", { x: 4, y: 4, width: 1.5, height: 1, fill: "#ffffff", opacity: 0.025 }, turfPat);
  el("rect", { x: 8, y: 1, width: 1.5, height: 1, fill: "#000000", opacity: 0.035 }, turfPat);

  // Luz quente dos refletores, ambiente, vinheta e brilho diagonal
  addStops(el("radialGradient", { id: "ambientGlow", cx: "50%", cy: "50%", r: "50%" }, defs), [
    ["0%", "#FFF4D8", 0.08],
    ["100%", "#FFF4D8", 0],
  ]);
  addStops(el("radialGradient", { id: "floodGrad", cx: "50%", cy: "50%", r: "50%" }, defs), [
    ["0%", "#FFF4D8", 0.2],
    ["45%", "#FFF4D8", 0.09],
    ["100%", "#FFF4D8", 0],
  ]);
  const vcx = proj.cx;
  const vcy = proj.y0 + proj.h * 0.5;
  const vr = proj.b * 0.62;
  const vSy = (proj.h * 0.62) / vr;
  addStops(
    el(
      "radialGradient",
      {
        id: "vigGrad",
        gradientUnits: "userSpaceOnUse",
        cx: 0,
        cy: 0,
        r: f(vr),
        gradientTransform: `translate(${f(vcx)},${f(vcy)}) scale(1,${f(vSy)})`,
      },
      defs
    ),
    [
      ["45%", "#020A16", 0],
      ["100%", "#020A16", 0.34],
    ]
  );
  addStops(el("linearGradient", { id: "sheenGrad", x1: 0, y1: 0, x2: 1, y2: 1 }, defs), [
    ["30%", "#FFFFFF", 0],
    ["46%", "#FFFFFF", 0.045],
    ["52%", "#FFFFFF", 0.06],
    ["68%", "#FFFFFF", 0],
  ]);

  // Gradientes de spill do letreiro sobre a arquibancada e o gramado (estático, atualiza só em eventos)
  const spillStandsGrad = el("linearGradient", { id: "spillStandsGrad", x1: 0, y1: 1, x2: 0, y2: 0 }, defs);
  const spillStands0 = el("stop", { offset: "0%", "stop-color": PALETTE.brandPanel, "stop-opacity": 0.14 }, spillStandsGrad);
  const spillStands1 = el("stop", { offset: "100%", "stop-color": PALETTE.brandPanel, "stop-opacity": 0 }, spillStandsGrad);

  const spillTurfGrad = el("linearGradient", { id: "spillTurfGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  const spillTurf0 = el("stop", { offset: "0%", "stop-color": PALETTE.brandPanel, "stop-opacity": 0.16 }, spillTurfGrad);
  const spillTurf1 = el("stop", { offset: "100%", "stop-color": PALETTE.brandPanel, "stop-opacity": 0 }, spillTurfGrad);

  // Recortes do gramado externo (até o letreiro) e do campo jogável (dentro das linhas brancas)
  const grassClip = el("clipPath", { id: "grassClip" }, defs);
  el("polygon", { points: ptsStr(grama) }, grassClip);
  const fieldClip = el("clipPath", { id: "fieldClip" }, defs);
  el("polygon", { points: ptsStr(campo) }, fieldClip);

  return {
    defs,
    spillStops: [spillStands0, spillStands1, spillTurf0, spillTurf1],
    stands: { yBackWall, cTL, cTR, cBL, cBR, lNear, rNear },
    _meta: { yArqTopo, yArqBase, altPlacaLonge, yPlacaBase, proj, W, H },
  };
}

function drawSideStand(svg, clipId, pStart, pEnd, crowdUrl, teamColorVar) {
  const g = el("g", { "clip-path": `url(#${clipId})` }, svg);
  const dx = pEnd.x - pStart.x;
  const dy = pEnd.y - pStart.y;
  const len = Math.hypot(dx, dy) || 1;
  const angDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const depth = 120;

  // Frame local com eixo X paralelo à parede lateral do campo e Y negativo subindo para a arquibancada
  const localG = el(
    "g",
    { transform: `translate(${f(pStart.x)},${f(pStart.y)}) rotate(${f(angDeg)})` },
    g
  );
  el("rect", { x: -40, y: -depth, width: f(len + 80), height: depth, fill: "url(#standsGrad)" }, localG);
  el("rect", { x: -40, y: -depth, width: f(len + 80), height: depth, fill: crowdUrl }, localG);

  // Degraus paralelos ao gol
  for (const rowY of [8, 16, 24, 38, 48, 58, 68, 80]) {
    el(
      "line",
      {
        x1: -40,
        y1: -rowY,
        x2: f(len + 80),
        y2: -rowY,
        stroke: "rgba(0,0,0,0.36)",
        "stroke-width": 1.3,
      },
      localG
    );
  }

  // Corredores verticais da arquibancada lateral
  for (let x = 28; x < len; x += 56) {
    el(
      "line",
      { x1: f(x), y1: 0, x2: f(x), y2: -depth, stroke: "rgba(6,10,14,0.44)", "stroke-width": 2.2 },
      localG
    );
  }

  // Faixa de concreto intermediária + filete na cor do time daquele lado
  el("rect", { x: -40, y: -22, width: f(len + 80), height: 4.2, fill: "#0B1015" }, localG);
  el("rect", { x: -40, y: -23.2, width: f(len + 80), height: 1.3, fill: teamColorVar, opacity: 0.5 }, localG);

  // Sombra da cobertura no topo e mureta na base
  el("rect", { x: -40, y: -depth, width: f(len + 80), height: 34, fill: "url(#roofShadowGrad)" }, localG);
  el("rect", { x: -40, y: -2.5, width: f(len + 80), height: 3, fill: "#0A110D" }, localG);
}

function buildStadiumAndPitch(svg, layout, stands) {
  const { W, H, proj, altPlacaLonge, yPlacaBase, grama } = layout;
  const { yBackWall, cTL, cTR, cBL, cBR, lNear, rNear } = stands;

  // Entorno verde-floresta escuro ao redor do campo e atrás do letreiro
  el("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#floorGrad)" }, svg);
  el(
    "ellipse",
    {
      cx: f(proj.cx),
      cy: f(proj.y0 + proj.h * 0.5),
      rx: f(proj.b * 0.78),
      ry: f(proj.h * 0.95),
      fill: "url(#ambientGlow)",
    },
    svg
  );

  // 1. Arquibancada esquerda (atrás da trave esquerda — mandante)
  drawSideStand(svg, "standLeftClip", lNear, cBL, "url(#crowdHomePat)", "var(--crowd-h1)");

  // 2. Arquibancada direita (atrás da trave direita — visitante)
  drawSideStand(svg, "standRightClip", cBR, rNear, "url(#crowdAwayPat)", "var(--crowd-a1)");

  // 3. Arquibancada central (fundo reto — dividida 50/50 mandante à esquerda / visitante à direita)
  const centerG = el("g", { "clip-path": "url(#standCenterClip)" }, svg);
  el("rect", { x: 0, y: 0, width: W, height: f(yBackWall + 2), fill: "url(#standsGrad)" }, centerG);

  const cLeft = el("g", { "clip-path": "url(#standsLeftClip)" }, centerG);
  el("rect", { x: 0, y: 0, width: f(proj.cx), height: f(yBackWall + 2), fill: "url(#crowdHomePat)" }, cLeft);
  const cRight = el("g", { "clip-path": "url(#standsRightClip)" }, centerG);
  el("rect", { x: f(proj.cx), y: 0, width: f(W - proj.cx), height: f(yBackWall + 2), fill: "url(#crowdAwayPat)" }, cRight);

  // Degraus horizontais da arquibancada central
  for (const frac of [0.24, 0.48, 0.78]) {
    const ry = yBackWall * frac;
    el("line", { x1: 0, y1: f(ry), x2: W, y2: f(ry), stroke: "rgba(0,0,0,0.35)", "stroke-width": 1.2 }, centerG);
  }

  // Corredores verticais da arquibancada central
  for (const frac of [0.16, 0.28, 0.4, 0.6, 0.72, 0.84]) {
    const xTop = W * frac;
    const xBot = proj.cx + (xTop - proj.cx) * 0.9;
    el("line", { x1: f(xTop), y1: 0, x2: f(xBot), y2: f(yBackWall), stroke: "rgba(6,10,14,0.42)", "stroke-width": 2 }, centerG);
  }

  // Faixa de concreto intermediária horizontal + filetes nas cores dos dois times
  const fasciaY = yBackWall * 0.54;
  el("rect", { x: 0, y: f(fasciaY), width: W, height: 4, fill: "#0B1015" }, centerG);
  el("rect", { x: 0, y: f(fasciaY - 1.2), width: f(proj.cx), height: 1.2, fill: "var(--crowd-h1)", opacity: 0.5 }, centerG);
  el("rect", { x: f(proj.cx), y: f(fasciaY - 1.2), width: f(W - proj.cx), height: 1.2, fill: "var(--crowd-a1)", opacity: 0.5 }, centerG);

  // Pilastra central separando mandante e visitante + sombra superior + mureta frontal
  el("rect", { x: f(proj.cx - 1.75), y: 0, width: 3.5, height: f(yBackWall + 2), fill: "rgba(8,12,16,0.82)" }, centerG);
  el("rect", { x: 0, y: 0, width: W, height: f(yBackWall * 0.45), fill: "url(#roofShadowGrad)" }, centerG);
  el("rect", { x: 0, y: f(yBackWall - 2.5), width: W, height: 3, fill: "#0A110D" }, centerG);

  // Colunas estruturais nos 2 cantos separando a arquibancada central das duas laterais
  el("line", { x1: f(cTL.x), y1: f(cTL.y), x2: f(cBL.x), y2: f(cBL.y), stroke: "#070B0E", "stroke-width": 4.2 }, svg);
  el("line", { x1: f(cTR.x), y1: f(cTR.y), x2: f(cBR.x), y2: f(cBR.y), stroke: "#070B0E", "stroke-width": 4.2 }, svg);

  // Spill do letreiro sobre a pista atrás da placa
  const leftFar = projectPoint(proj, -PAD_X, FAR_V);
  const rightFar = projectPoint(proj, 1 + PAD_X, FAR_V);
  el(
    "rect",
    {
      x: f(leftFar.x),
      y: f(yPlacaBase - altPlacaLonge * 2.1),
      width: f(rightFar.x - leftFar.x),
      height: f(altPlacaLonge * 1.15),
      fill: "url(#spillStandsGrad)",
    },
    svg
  );

  // Gramado externo mais escuro (fora das linhas brancas até o letreiro) + campo jogável mais vibrante dentro das linhas
  const pitchG = el("g", { "clip-path": "url(#grassClip)" }, svg);
  el("rect", { x: 0, y: 0, width: W, height: H, fill: PALETTE.gramaForaB }, pitchG);
  for (let i = 0; i <= 12; i += 2) {
    const u0 = i / 12;
    const u1 = i < 12 ? (i + 1) / 12 : 1 + PAD_X;
    el(
      "polygon",
      {
        points: ptsStr([
          projectPoint(proj, u0, FAR_V),
          projectPoint(proj, u1, FAR_V),
          projectPoint(proj, u1, NEAR_V),
          projectPoint(proj, u0, NEAR_V),
        ]),
        fill: PALETTE.gramaForaA,
      },
      pitchG
    );
  }

  // Campo jogável interno (dentro das 4 linhas brancas) com 12 faixas vivas
  const fieldG = el("g", { "clip-path": "url(#fieldClip)" }, pitchG);
  el("rect", { x: 0, y: 0, width: W, height: H, fill: PALETTE.gramaB }, fieldG);
  for (let i = 0; i < 12; i += 2) {
    const u0 = i / 12;
    const u1 = (i + 1) / 12;
    el(
      "polygon",
      {
        points: ptsStr([
          projectPoint(proj, u0, 0),
          projectPoint(proj, u1, 0),
          projectPoint(proj, u1, 1),
          projectPoint(proj, u0, 1),
        ]),
        fill: PALETTE.gramaA,
      },
      fieldG
    );
  }

  el("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#turfPat)" }, pitchG);

  for (const [fu, fv] of FLOODLIGHTS) {
    const pt = projectPoint(proj, fu, fv);
    const rx = 0.52 * proj.compM * pxPerMeterX(proj, fv);
    const ry = rx * aspectAt(proj, fv);
    el("ellipse", { cx: f(pt.x), cy: f(pt.y), rx: f(rx), ry: f(ry), fill: "url(#floodGrad)" }, pitchG);
  }

  el("rect", { x: 0, y: 0, width: W, height: H, fill: "url(#vigGrad)" }, pitchG);

  const gx0 = Math.max(0, grama[3].x);
  const gx1 = Math.min(W, grama[2].x);
  el(
    "rect",
    {
      x: f(gx0),
      y: f(grama[0].y),
      width: f(gx1 - gx0),
      height: f(grama[3].y - grama[0].y),
      fill: "url(#sheenGrad)",
    },
    pitchG
  );

  el(
    "rect",
    {
      x: f(leftFar.x),
      y: f(yPlacaBase),
      width: f(rightFar.x - leftFar.x),
      height: f(altPlacaLonge * 1.4),
      fill: "url(#spillTurfGrad)",
    },
    pitchG
  );
}

function arcPathD(proj, cu, cv, radiusM, a0, a1, steps, close) {
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const ang = a0 + ((a1 - a0) * i) / steps;
    const p = projectPoint(proj, cu + uMeters(proj, radiusM) * Math.cos(ang), cv + vMeters(radiusM) * Math.sin(ang));
    d += `${i === 0 ? "M" : "L"}${f(p.x)},${f(p.y)}`;
  }
  return close ? `${d}Z` : d;
}

function boxPathD(proj, baseU, dir, depthM, widthM) {
  const v0 = vMeters(34 - widthM / 2);
  const v1 = vMeters(34 + widthM / 2);
  const u1 = baseU + dir * uMeters(proj, depthM);
  const p0 = projectPoint(proj, baseU, v0);
  const p1 = projectPoint(proj, u1, v0);
  const p2 = projectPoint(proj, u1, v1);
  const p3 = projectPoint(proj, baseU, v1);
  return `M${f(p0.x)},${f(p0.y)}L${f(p1.x)},${f(p1.y)}L${f(p2.x)},${f(p2.y)}L${f(p3.x)},${f(p3.y)}`;
}

function buildPitchLinesAndFlags(svg, layout) {
  const { proj } = layout;
  const g = el(
    "g",
    {
      fill: "none",
      stroke: PALETTE.linha,
      "stroke-width": 1.15,
      "stroke-linejoin": "round",
    },
    svg
  );

  const tl = projectPoint(proj, 0, 0);
  const tr = projectPoint(proj, 1, 0);
  const br = projectPoint(proj, 1, 1);
  const bl = projectPoint(proj, 0, 1);

  const parts = [
    quadD([tl, tr, br, bl]),
    `M${f(proj.cx)},${f(tl.y)}L${f(proj.cx)},${f(bl.y)}`,
    arcPathD(proj, 0.5, 0.5, CIRCLE_R, 0, Math.PI * 2, 48, true),
    boxPathD(proj, 0, 1, PEN_BOX_X, PEN_BOX_W),
    boxPathD(proj, 0, 1, GOAL_BOX_X, GOAL_BOX_W),
    boxPathD(proj, 1, -1, PEN_BOX_X, PEN_BOX_W),
    boxPathD(proj, 1, -1, GOAL_BOX_X, GOAL_BOX_W),
    arcPathD(proj, uMeters(proj, 11), 0.5, CIRCLE_R, -PEN_ARC_ANGLE, PEN_ARC_ANGLE, 28, false),
    arcPathD(proj, 1 - uMeters(proj, 11), 0.5, CIRCLE_R, Math.PI - PEN_ARC_ANGLE, Math.PI + PEN_ARC_ANGLE, 28, false),
    arcPathD(proj, 0, 0, 1, 0, Math.PI / 2, 8, false),
    arcPathD(proj, 1, 0, 1, Math.PI / 2, Math.PI, 8, false),
    arcPathD(proj, 1, 1, 1, Math.PI, Math.PI * 1.5, 8, false),
    arcPathD(proj, 0, 1, 1, Math.PI * 1.5, Math.PI * 2, 8, false),
  ];
  el("path", { d: parts.join(" ") }, g);

  // Marca central e marcas de pênalti
  for (const [u, v] of [
    [0.5, 0.5],
    [uMeters(proj, 11), 0.5],
    [1 - uMeters(proj, 11), 0.5],
  ]) {
    const pt = projectPoint(proj, u, v);
    el("ellipse", { cx: f(pt.x), cy: f(pt.y), rx: 1.9, ry: 1.35, fill: PALETTE.linha, stroke: "none" }, g);
  }

  // Bandeirinhas de escanteio (haste branca + flâmula amarela)
  const flagsG = el("g", {}, svg);
  for (const [cu, cv] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]) {
    const pt = projectPoint(proj, cu, cv);
    const hPx = pxPerMeterZ(proj, cv, FLAG_H);
    el(
      "line",
      {
        x1: f(pt.x),
        y1: f(pt.y),
        x2: f(pt.x),
        y2: f(pt.y - hPx),
        stroke: "rgba(255,255,255,0.85)",
        "stroke-width": 1.1,
      },
      flagsG
    );
    el(
      "polygon",
      {
        points: ptsStr([
          { x: pt.x, y: pt.y - hPx },
          { x: pt.x + hPx * 0.62, y: pt.y - hPx + hPx * 0.22 },
          { x: pt.x, y: pt.y - hPx * 0.58 },
        ]),
        fill: PALETTE.cartaoAmarelo,
      },
      flagsG
    );
  }
}

// --- Letreiro LED curvo 3D em 3 lados (faixas SVG com cisalhamento vertical + CSS GPU) ---

const BOARD_SPEED_BASE_MPS = 2.3;
const BOARD_SPEED_EVENT_MPS = 6.2;
const SIDE_SEGMENTS = 3;
const CURVE_SEGMENTS = 3;

function modPos(x, m) {
  return ((x % m) + m) % m;
}

function ribbonPolyFromUV(proj, uvList) {
  const bottom = [];
  const top = [];
  for (const [u, v] of uvList) {
    const p = projectPoint(proj, u, v);
    const h = boardHeightPx(proj, v);
    bottom.push(p);
    top.push({ x: p.x, y: p.y - h });
  }
  return { bottom, top, ring: [...bottom, ...top.slice().reverse()] };
}

function buildBillboardStrips(proj) {
  const compM = proj.compM;
  const curveU = 5 / compM;
  const sideLenM = (NEAR_V - CURVE_START_V) * 68;
  const curveLenM = (Math.PI * 5) / 2;
  const farLenM = (1 + 2 * PAD_X) * compM - 10;
  const scaleS = pxPerMeterX(proj, FAR_V);

  const strips = [];
  let sCursor = 0;

  const pushStrip = (u0, v0, u1, v1, segLenM, shade) => {
    const p0 = projectPoint(proj, u0, v0);
    const p1 = projectPoint(proj, u1, v1);
    const h0 = boardHeightPx(proj, v0);
    const h1 = boardHeightPx(proj, v1);
    const uLen = Math.max(1, segLenM * scaleS);
    const ring = [p0, p1, { x: p1.x, y: p1.y - h1 }, { x: p0.x, y: p0.y - h0 }];
    strips.push({
      p0,
      p1,
      h0,
      h1,
      hMid: (h0 + h1) / 2,
      s0Px: sCursor * scaleS,
      uLen,
      ring,
      shade,
    });
    sCursor += segLenM;
  };

  // 1. Lateral esquerda (de perto para longe — letras crescem em perspectiva)
  for (let i = 0; i < SIDE_SEGMENTS; i++) {
    const va = lerp(NEAR_V, CURVE_START_V, i / SIDE_SEGMENTS);
    const vb = lerp(NEAR_V, CURVE_START_V, (i + 1) / SIDE_SEGMENTS);
    pushStrip(-PAD_X, va, -PAD_X, vb, sideLenM / SIDE_SEGMENTS, 0.22);
  }

  // 2. Curva esquerda (3 acordes com letras verticais acompanhando a curva)
  for (let i = 0; i < CURVE_SEGMENTS; i++) {
    const a0 = Math.PI + ((Math.PI / 2) * i) / CURVE_SEGMENTS;
    const a1 = Math.PI + ((Math.PI / 2) * (i + 1)) / CURVE_SEGMENTS;
    const c0 = curvePoint(compM, -1, a0);
    const c1 = curvePoint(compM, -1, a1);
    const sh = lerp(0.2, 0.03, (i + 0.5) / CURVE_SEGMENTS);
    pushStrip(c0.u, c0.v, c1.u, c1.v, curveLenM / CURVE_SEGMENTS, sh);
  }

  // 3. Parede de fundo (reta superior)
  pushStrip(-PAD_X + curveU, FAR_V, 1 + PAD_X - curveU, FAR_V, farLenM, 0);

  // 4. Curva direita (3 acordes suaves)
  for (let i = 0; i < CURVE_SEGMENTS; i++) {
    const a0 = 1.5 * Math.PI + ((Math.PI / 2) * i) / CURVE_SEGMENTS;
    const a1 = 1.5 * Math.PI + ((Math.PI / 2) * (i + 1)) / CURVE_SEGMENTS;
    const c0 = curvePoint(compM, 1, a0);
    const c1 = curvePoint(compM, 1, a1);
    const sh = lerp(0.03, 0.2, (i + 0.5) / CURVE_SEGMENTS);
    pushStrip(c0.u, c0.v, c1.u, c1.v, curveLenM / CURVE_SEGMENTS, sh);
  }

  // 5. Lateral direita (de longe para perto)
  for (let i = 0; i < SIDE_SEGMENTS; i++) {
    const va = lerp(CURVE_START_V, NEAR_V, i / SIDE_SEGMENTS);
    const vb = lerp(CURVE_START_V, NEAR_V, (i + 1) / SIDE_SEGMENTS);
    pushStrip(1 + PAD_X, va, 1 + PAD_X, vb, sideLenM / SIDE_SEGMENTS, 0.22);
  }

  return { strips, scaleS };
}

function buildBillboard(ledSvg, layout) {
  const { proj } = layout;
  const compM = proj.compM;
  const defs = el("defs", {}, ledSvg);
  const glyphGrad = el("linearGradient", { id: "ledGlyphGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  const glyphTopStop = el("stop", { offset: "0%", "stop-color": PALETTE.brandGlyphTop }, glyphGrad);
  const glyphBotStop = el("stop", { offset: "100%", "stop-color": PALETTE.brandGlyphBottom }, glyphGrad);

  // Contorno suave contínuo da placa LED nos 3 lados + 2 curvas
  const leftCurveUV = [];
  const rightCurveUV = [];
  for (let i = 0; i <= CURVE_STEPS; i++) {
    const aL = Math.PI + ((Math.PI / 2) * i) / CURVE_STEPS;
    const pL = curvePoint(compM, -1, aL);
    leftCurveUV.push([pL.u, pL.v]);

    const aR = 1.5 * Math.PI + ((Math.PI / 2) * i) / CURVE_STEPS;
    const pR = curvePoint(compM, 1, aR);
    rightCurveUV.push([pR.u, pR.v]);
  }

  const fullUV = [
    [-PAD_X, NEAR_V],
    [-PAD_X, CURVE_START_V],
    ...leftCurveUV.slice(1),
    ...rightCurveUV,
    [1 + PAD_X, NEAR_V],
  ];
  const fullPoly = ribbonPolyFromUV(proj, fullUV);
  const { strips, scaleS } = buildBillboardStrips(proj);
  const hRef = layout.altPlacaLonge;
  const fontSize = Math.max(9.5, hRef * 0.84);

  const boardG = el("g", { class: "led-board" }, ledSvg);

  // Fundo contínuo da placa LED nos 3 lados + curvas
  const panelShape = el("polygon", { points: ptsStr(fullPoly.ring), fill: PALETTE.brandPanel }, boardG);

  // Nó auxiliar invisível para medir o avanço exato de 1 repetição do texto em unidades locais
  const measureEl = el(
    "text",
    {
      x: -9999,
      y: -9999,
      opacity: 0,
      "font-size": f(fontSize),
      "font-weight": 800,
      class: "led-text",
      "aria-hidden": "true",
    },
    boardG
  );

  // 13 faixas sincronizadas: hastes verticais 100% em pé (c=0) + perspectiva 3D real nas laterais e curvas
  const stripViews = [];
  strips.forEach((st, idx) => {
    const clipId = `ledStripClip${idx}`;
    const cp = el("clipPath", { id: clipId }, defs);
    // Pequena sobreposição de 0.6px nas bordas evita filetes de antialiasing entre segmentos
    const dx = st.p1.x - st.p0.x;
    const dy = st.p1.y - st.p0.y;
    const segPx = Math.hypot(dx, dy) || 1;
    const ux = (dx / segPx) * 0.6;
    const uy = (dy / segPx) * 0.6;
    const clipPts = [
      { x: st.ring[0].x - ux, y: st.ring[0].y - uy },
      { x: st.ring[1].x + ux, y: st.ring[1].y + uy },
      { x: st.ring[2].x + ux, y: st.ring[2].y + uy },
      { x: st.ring[3].x - ux, y: st.ring[3].y - uy },
    ];
    el("polygon", { points: ptsStr(clipPts) }, cp);

    const wrap = el("g", { "clip-path": `url(#${clipId})` }, boardG);
    const a = dx / st.uLen;
    const b = dy / st.uLen;
    const d = st.hMid / hRef;
    const e = st.p0.x;
    const ty = st.p0.y - st.hMid;
    const shearG = el(
      "g",
      { transform: `matrix(${f(a)},${f(b)},0,${f(d)},${f(e)},${f(ty)})` },
      wrap
    );
    const scrollG = el("g", { class: "led-scroll" }, shearG);

    if (st.shade > 0) {
      el("polygon", { points: ptsStr(st.ring), fill: `rgba(0,0,0,${f(st.shade)})` }, boardG);
    }

    stripViews.push({ st, scrollG });
  });

  // Moldura superior sutil do letreiro
  const topRimD = fullPoly.top.map((p, i) => `${i === 0 ? "M" : "L"}${f(p.x)},${f(p.y)}`).join(" ");
  el("path", { d: topRimD, fill: "none", stroke: "rgba(255,255,255,0.2)", "stroke-width": 1 }, boardG);

  return {
    boardG,
    panelShape,
    glyphTopStop,
    glyphBotStop,
    measureEl,
    stripViews,
    hRef,
    fontSize,
    scaleS,
  };
}

// --- Traves 3D com rede e sombras (camada frontal) ---

function buildNetFace(parent, p0, p1, p2, p3) {
  el("polygon", { points: ptsStr([p0, p1, p2, p3]), fill: "rgba(224,232,242,0.1)" }, parent);
  let d = "";
  for (let i = 1; i < 4; i++) {
    const t = i / 4;
    d += `M${f(lerp(p0.x, p1.x, t))},${f(lerp(p0.y, p1.y, t))}L${f(lerp(p3.x, p2.x, t))},${f(lerp(p3.y, p2.y, t))}`;
  }
  for (let i = 1; i < 6; i++) {
    const t = i / 6;
    d += `M${f(lerp(p0.x, p3.x, t))},${f(lerp(p0.y, p3.y, t))}L${f(lerp(p1.x, p2.x, t))},${f(lerp(p1.y, p2.y, t))}`;
  }
  el("path", { d, fill: "none", stroke: "rgba(224,232,242,0.34)", "stroke-width": 0.55 }, parent);
}

function buildGoal(svg, proj, goalU, dir) {
  const vFar = vMeters(34 - GOAL_W / 2);
  const vNear = vMeters(34 + GOAL_W / 2);
  const uBack = goalU + dir * uMeters(proj, GOAL_D);

  const p3 = (u, v, z) => {
    const p = projectPoint(proj, u, v);
    p.y -= pxPerMeterZ(proj, v, z);
    return p;
  };

  const frontNearBot = p3(goalU, vNear, 0);
  const frontFarBot = p3(goalU, vFar, 0);
  const frontFarTop = p3(goalU, vFar, GOAL_H);
  const frontNearTop = p3(goalU, vNear, GOAL_H);
  const backFarBot = p3(uBack, vFar, 0);
  const backNearBot = p3(uBack, vNear, 0);
  const backFarTop = p3(uBack, vFar, GOAL_H * GOAL_BACK_RATIO);
  const backNearTop = p3(uBack, vNear, GOAL_H * GOAL_BACK_RATIO);

  const g = el("g", {}, svg);

  // Sombras no chão e fundo
  el("polygon", { points: ptsStr([frontFarBot, frontNearBot, backNearBot, backFarBot]), fill: "rgba(0,0,0,0.22)" }, g);
  el("polygon", { points: ptsStr([backFarBot, backFarTop, backNearTop, backNearBot]), fill: "rgba(0,0,0,0.15)" }, g);

  // 4 faces da rede
  buildNetFace(g, backFarBot, backFarTop, backNearTop, backNearBot);
  buildNetFace(g, frontFarBot, frontFarTop, backFarTop, backFarBot);
  buildNetFace(g, frontFarTop, frontNearTop, backNearTop, backFarTop);
  buildNetFace(g, frontNearBot, frontNearTop, backNearTop, backNearBot);

  // Hastes traseiras
  const backFrameD =
    `M${f(frontFarTop.x)},${f(frontFarTop.y)}L${f(backFarTop.x)},${f(backFarTop.y)}L${f(backFarBot.x)},${f(backFarBot.y)}` +
    `M${f(frontNearTop.x)},${f(frontNearTop.y)}L${f(backNearTop.x)},${f(backNearTop.y)}L${f(backNearBot.x)},${f(backNearBot.y)}` +
    `M${f(backFarTop.x)},${f(backFarTop.y)}L${f(backNearTop.x)},${f(backNearTop.y)}`;
  el("path", { d: backFrameD, fill: "none", stroke: "rgba(224,232,242,0.58)", "stroke-width": 0.75 }, g);

  // Traves frontais + travessão com contorno de profundidade
  const frontD = `M${f(frontFarBot.x)},${f(frontFarBot.y)}L${f(frontFarTop.x)},${f(frontFarTop.y)}L${f(frontNearTop.x)},${f(frontNearTop.y)}L${f(frontNearBot.x)},${f(frontNearBot.y)}`;
  el(
    "path",
    {
      d: frontD,
      fill: "none",
      stroke: "rgba(0,0,0,0.32)",
      "stroke-width": 3.4,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    },
    g
  );
  el(
    "path",
    {
      d: frontD,
      fill: "none",
      stroke: "#FFFFFF",
      "stroke-width": 2,
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
    },
    g
  );
}

// --- Bola 3D vetorial (pentágonos projetados de icosaedro em SVG) ---

export function buildSoccerBallPanels(groupNode) {
  if (!groupNode) return;
  clearSvg(groupNode);

  const phi = (1 + Math.sqrt(5)) / 2;
  const r = 5.2;
  const pentR = 0.34;
  const cosR = Math.cos(pentR);
  const sinR = Math.sin(pentR);
  const tilt = 0.45;
  const cosTilt = Math.cos(tilt);
  const sinTilt = Math.sin(tilt);
  const roll = 0.28;
  const cosT = Math.cos(roll);
  const sinT = Math.sin(roll);

  for (const s1 of [-1, 1]) {
    for (const s2 of [-phi, phi]) {
      for (const [x, y, z] of [
        [0, s1, s2],
        [s1, s2, 0],
        [s2, 0, s1],
      ]) {
        const len = Math.hypot(x, y, z);
        const nx = x / len;
        const ny = y / len;
        const nz = z / len;
        const rz = -nx * sinT + nz * cosT;
        const depth = ny * sinTilt + rz * cosTilt;
        if (depth <= -0.15) continue;

        const [ux, uy, uz] = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        let tx = ny * uz - nz * uy;
        let ty = nz * ux - nx * uz;
        let tz = nx * uy - ny * ux;
        const tl = Math.hypot(tx, ty, tz);
        tx /= tl;
        ty /= tl;
        tz /= tl;
        const bx = ny * tz - nz * ty;
        const by = nz * tx - nx * tz;
        const bz = nx * ty - ny * tx;

        const pts = [];
        for (let k = 0; k < 5; k++) {
          const ang = (k * Math.PI * 2) / 5;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const vx = nx * cosR + (tx * ca + bx * sa) * sinR;
          const vy = ny * cosR + (ty * ca + by * sa) * sinR;
          const vz = nz * cosR + (tz * ca + bz * sa) * sinR;
          const rx = vx * cosT + vz * sinT;
          const rzv = -vx * sinT + vz * cosT;
          const py = vy * cosTilt - rzv * sinTilt;
          pts.push(`${f(r * rx)},${f(-r * py)}`);
        }

        const alpha = 0.55 + 0.4 * (depth > 0 ? depth : 0);
        el("polygon", { points: pts.join(" "), fill: "#212936", opacity: f(alpha) }, groupNode);
      }
    }
  }
}

// --- Controlador Público do Palco Vetorial (Back SVG + Front Goals SVG) ---

export class StageSvg {
  constructor(backSvg, ledSvg, goalsSvg) {
    this.backSvg = backSvg;
    this.ledSvg = ledSvg;
    this.goalsSvg = goalsSvg;
    this.brandText = DEFAULT_BILLBOARD;
    this.eventModeActive = false;
    this.layout = createProjection(STAGE_W, STAGE_H);

    const vb = `0 0 ${STAGE_W} ${STAGE_H}`;
    this.backSvg.setAttribute("viewBox", vb);
    this.ledSvg.setAttribute("viewBox", vb);
    this.goalsSvg.setAttribute("viewBox", vb);

    this._renderAll();
  }

  _renderAll() {
    clearSvg(this.backSvg);
    clearSvg(this.ledSvg);
    clearSvg(this.goalsSvg);

    const defRefs = buildDefs(this.backSvg, this.layout);
    this.spillStops = defRefs.spillStops;

    // Camada 100% estática (arquibancadas, gramado, refletores, vinheta e linhas): cacheada na GPU sem repaint por frame
    buildStadiumAndPitch(this.backSvg, this.layout, defRefs.stands);
    buildPitchLinesAndFlags(this.backSvg, this.layout);

    // Camada isolada do letreiro LED animado (evita repintar o estádio inteiro em cada frame mobile)
    this.billboard = buildBillboard(this.ledSvg, this.layout);
    this.glyphTopStop = this.billboard.glyphTopStop;
    this.glyphBotStop = this.billboard.glyphBotStop;

    // Camada frontal estática das traves 3D
    buildGoal(this.goalsSvg, this.layout.proj, 0, -1);
    buildGoal(this.goalsSvg, this.layout.proj, 1, 1);

    this.setTeamColors("#E30613", "#FFFFFF", "#FFDF1B", "#FFFFFF");
    this.setBillboardText(this.brandText);
  }

  // Sem rebuild em resize: SVG vetorial escala nativamente na GPU pelo viewBox fixo.
  resize() {}

  _safeHex(color, fallback) {
    if (typeof color !== "string") return fallback;
    const clean = color.trim().replace(/^#/, "");
    return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean}` : fallback;
  }

  setTeamColors(homePrimary, homeSecondary, awayPrimary, awaySecondary) {
    this.backSvg.style.setProperty("--crowd-h1", this._safeHex(homePrimary, "#E30613"));
    this.backSvg.style.setProperty("--crowd-h2", this._safeHex(homeSecondary, "#FFFFFF"));
    this.backSvg.style.setProperty("--crowd-a1", this._safeHex(awayPrimary, "#FFDF1B"));
    this.backSvg.style.setProperty("--crowd-a2", this._safeHex(awaySecondary, "#FFFFFF"));
  }

  setHomeColors(primary, secondary) {
    this.backSvg.style.setProperty("--crowd-h1", this._safeHex(primary, "#E30613"));
    this.backSvg.style.setProperty("--crowd-h2", this._safeHex(secondary, "#FFFFFF"));
  }

  setBillboardText(text) {
    const raw = typeof text === "string" ? text.trim().slice(0, 64) : "";
    const clean = raw || DEFAULT_BILLBOARD;
    this.brandText = clean;
    if (!this.eventModeActive) {
      this._applyBillboard(clean, PALETTE.brandGlyphTop, PALETTE.brandGlyphBottom, PALETTE.brandPanel, false);
    }
  }

  setBillboardMode(mode = "default", opts = {}) {
    if (mode === "default") {
      this.eventModeActive = false;
      this._applyBillboard(this.brandText, PALETTE.brandGlyphTop, PALETTE.brandGlyphBottom, PALETTE.brandPanel, false);
      return;
    }

    let text = this.brandText;
    let panel = PALETTE.brandPanel;
    let glyph = "#FFFFFF";

    if (mode === "goal") {
      text = "GOL!";
      panel = this._safeHex(opts.teamColor, PALETTE.brandPanel);
      glyph = isLightColor(panel) ? PALETTE.escuroContraste : "#FFFFFF";
    } else if (mode === "penalty") {
      text = "PÊNALTI";
      panel = this._safeHex(opts.teamColor, PALETTE.brandPanel);
      glyph = isLightColor(panel) ? PALETTE.escuroContraste : "#FFFFFF";
    } else if (mode === "yellow") {
      text = "AMARELO";
      panel = PALETTE.cartaoAmarelo;
      glyph = PALETTE.escuroContraste;
    } else if (mode === "red") {
      text = "VERMELHO";
      panel = PALETTE.cartaoVermelho;
      glyph = "#FFFFFF";
    } else if (mode === "var") {
      text = "VAR";
      panel = PALETTE.varAzul;
      glyph = "#FFFFFF";
    }

    this.eventModeActive = true;
    this._applyBillboard(text, glyph, glyph, panel, true);
  }

  _applyBillboard(text, glyphTop, glyphBot, panelColor, isEvent) {
    if (!this.billboard) return;
    const { boardG, panelShape, measureEl, stripViews, hRef, fontSize, scaleS } = this.billboard;
    const safePanel = this._safeHex(panelColor, PALETTE.brandPanel);
    const safeTop = this._safeHex(glyphTop, PALETTE.brandGlyphTop);
    const safeBot = this._safeHex(glyphBot, PALETTE.brandGlyphBottom);
    const safeText = typeof text === "string" ? text.slice(0, 64) : DEFAULT_BILLBOARD;

    panelShape.setAttribute("fill", safePanel);
    this.glyphTopStop.setAttribute("stop-color", safeTop);
    this.glyphBotStop.setAttribute("stop-color", safeBot);
    for (const st of this.spillStops) st.setAttribute("stop-color", safePanel);

    measureEl.textContent = safeText;
    let textW = 0;
    try {
      textW = measureEl.getComputedTextLength();
    } catch {
      textW = 0;
    }
    if (!textW || textW < 10) {
      textW = Math.max(24, safeText.length * fontSize * 0.6);
    }

    const gapPx = Math.max(22, 4.6 * scaleS);
    const tileW = Math.max(46, Math.round(textW + gapPx));
    const midY = hRef * 0.54;
    const dY = hRef * 0.52;
    const dR = Math.max(1.5, hRef * 0.14);

    const speedPx = (isEvent ? BOARD_SPEED_EVENT_MPS : BOARD_SPEED_BASE_MPS) * scaleS;
    const durSec = Math.max(1.2, tileW / Math.max(1, speedPx));
    boardG.style.setProperty("--led-tile", `${tileW}px`);
    boardG.style.setProperty("--led-dur", `${durSec.toFixed(2)}s`);

    for (const { st, scrollG } of stripViews) {
      clearSvg(scrollG);
      const phase = modPos(st.s0Px, tileW);
      const startIdx = -1;
      const endIdx = Math.ceil((st.uLen + phase) / tileW) + 1;

      for (let i = startIdx; i <= endIdx; i++) {
        const ox = i * tileW - phase;
        const t = el(
          "text",
          {
            x: f(ox),
            y: f(midY),
            fill: "url(#ledGlyphGrad)",
            "font-size": f(fontSize),
            "font-weight": 800,
            "dominant-baseline": "central",
            class: "led-text",
          },
          scrollG
        );
        t.textContent = safeText;

        const dcx = ox + textW + gapPx / 2;
        el(
          "polygon",
          {
            points: ptsStr([
              { x: dcx, y: dY - dR },
              { x: dcx + dR * 0.72, y: dY },
              { x: dcx, y: dY + dR },
              { x: dcx - dR * 0.72, y: dY },
            ]),
            fill: "url(#ledGlyphGrad)",
          },
          scrollG
        );
      }
    }
  }

  project(u, v) {
    return projectPoint(this.layout.proj, u, v);
  }

  projectPct(u, v) {
    const p = projectPoint(this.layout.proj, u, v);
    return {
      x: (p.x / this.layout.W) * 100,
      y: (p.y / this.layout.H) * 100,
    };
  }

  goalMouthPct(attackingTeam) {
    const targetU = attackingTeam === "home" ? 1 : 0;
    const p = projectPoint(this.layout.proj, targetU, 0.5);
    p.y -= pxPerMeterZ(this.layout.proj, 0.5, GOAL_H * 0.45);
    return {
      x: (p.x / this.layout.W) * 100,
      y: (p.y / this.layout.H) * 100,
    };
  }

  aspectAt(v) {
    return aspectAt(this.layout.proj, v);
  }

  get standsBottomPct() {
    return (this.layout.yArqBase / this.layout.H) * 100;
  }

  destroy() {}
}
