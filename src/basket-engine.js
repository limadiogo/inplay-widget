// Live Basketball Match Tracker engine (pt-BR UI labels), 100% SVG + CSS (zero canvas).
// Consumes structured live match update payloads and drives court animations, scoreboard, and stats.

import {
  BasketStageSvg,
  BASKET_HOOP_U,
  BASKET_FT_U,
  BASKET_MISS_BOUNCE,
  isLightColor,
} from "./basket-stage-svg.js";

const DEFAULT_HOME_COLOR = "#E30613";
const DEFAULT_AWAY_COLOR = "#FFDF1B";

const PLACEHOLDER_COLORS = new Set(["D446BA", "00C1BA", "FF00FF", "00FFFF"]);

export const BASKET_EVENTS = {
  1062: { type: "possession", label: "Arremesso", icon: "🏀" },
  1074: { type: "score", points: 2, label: "Cesta de 2", icon: "🏀" },
  1075: { type: "score", points: 3, label: "Cesta de 3", icon: "🔥" },
  1077: { type: "possession", label: "Posse de bola", icon: "🏀" },
  1078: { type: "freethrow_awarded", label: "Lance livre", icon: "🎯" },
  1079: { type: "score", points: 1, label: "Lance livre convertido", icon: "✅" },
  1080: { type: "miss", points: 1, label: "Lance livre perdido", icon: "❌" },
  1081: { type: "timeout", label: "Pedido de tempo", icon: "⏱" },
  1082: { type: "end_phase", label: "Fim do quarto", icon: "🔔" },
  1083: { type: "end_phase", label: "Intervalo", icon: "⏱" },
  1084: { type: "end_phase", label: "Fim de jogo", icon: "🏁" },
  1085: { type: "start_phase", label: "Prorrogação", icon: "⚡" },
  1086: { type: "foul", label: "Falta", icon: "🚨" },
  1087: { type: "start_phase", label: "1º quarto", icon: "🏀" },
  1088: { type: "start_phase", label: "2º quarto", icon: "🏀" },
  1089: { type: "start_phase", label: "3º quarto", icon: "🏀" },
  1090: { type: "start_phase", label: "4º quarto", icon: "🏀" },
  1091: { type: "start_phase", label: "1º tempo", icon: "🏀" },
  1092: { type: "start_phase", label: "2º tempo", icon: "🏀" },
  1094: { type: "miss", points: 3, label: "Arremesso de 3 errado", icon: "❌" },
  1095: { type: "miss", points: 2, label: "Arremesso de 2 errado", icon: "❌" },
  1109: { type: "jumpball", label: "Bola ao alto", icon: "⬆️" },
  1110: { type: "jumpball", label: "Bola ao alto", icon: "⬆️" },
  1112: { type: "rebound", label: "Rebote", icon: "↩️" },
  1113: { type: "rebound", label: "Rebote defensivo", icon: "🛡️" },
  1114: { type: "rebound", label: "Rebote ofensivo", icon: "↩️" },
  1115: { type: "card", label: "Roubo de bola", icon: "⚡" },
  1116: { type: "card", label: "Turnover — Violação", icon: "🔄" },
  1117: { type: "card", label: "Turnover — Fora", icon: "🔄" },
  1118: { type: "clock_stopped", label: "Jogo parado", icon: "⏸" },
  1119: { type: "clock_stopped", label: "Ajuste de relógio", icon: "⏱" },
  1120: { type: "card", label: "Substituição", icon: "🔄" },
  1121: { type: "ejection", label: "Expulsão", icon: "🟥" },
  1122: { type: "timeout_over", label: "Fim do pedido de tempo", icon: "▶️" },
  1123: { type: "review", label: "Revisão de vídeo", icon: "📺" },
  1124: { type: "card", label: "Toco", icon: "✋" },
  1133: { type: "jumpball", label: "Bola em jogo", icon: "🏀" },
  1135: { type: "end_phase", label: "Fim da prorrogação", icon: "🔔" },
  1139: { type: "early_payout", label: "Pagamento antecipado", icon: "⭐" },
};

const BASKET_STAT_KEYS = [
  ["3 Pts", "Cestas de 3", 0],
  ["2 Pts", "Cestas de 2", 0],
  ["Ft", "Lances livres", 0],
  ["Free Throws", "Aproveitamento LL", 2],
  ["Fouls", "Faltas", 0],
  ["Timeout", "Pedidos de tempo", 0],
  ["Rebounds", "Rebotes", 0],
  ["Assists", "Assistências", 0],
  ["Turnovers", "Turnovers", 0],
  ["Blocks", "Tocos", 0],
  ["Steals", "Roubos de bola", 0],
];

function parseHexRgb(hex) {
  const clean = (hex || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbDistSq(a, b) {
  if (!a || !b) return Infinity;
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}

function isTooDark(hex) {
  const rgb = parseHexRgb(hex);
  return rgb ? rgbDistSq(rgb, [21, 21, 21]) < 4200 : true;
}

function isNear(hexA, hexB) {
  return rgbDistSq(parseHexRgb(hexA), parseHexRgb(hexB)) < 6400;
}

export function extractKitColor(teamObj) {
  if (!teamObj || typeof teamObj !== "object") return null;
  const si = teamObj.kit?.si;
  if (typeof si !== "string") return null;
  for (const raw of si.split(",").slice(0, 4)) {
    const c = raw.trim().replace(/^#/, "").toUpperCase();
    if (/^[0-9A-F]{6}$/.test(c) && !PLACEHOLDER_COLORS.has(c)) {
      return `#${c}`;
    }
  }
  return null;
}

export function resolveBasketColors(homeRaw, awayRaw) {
  const home = homeRaw && !isTooDark(homeRaw) ? homeRaw : DEFAULT_HOME_COLOR;
  let away = awayRaw && !isTooDark(awayRaw) && !isNear(home, awayRaw) ? awayRaw : null;
  if (!away) {
    away = !isNear(home, "#FFDF1B") ? "#FFDF1B" : !isNear(home, "#38BDF8") ? "#38BDF8" : "#FFFFFF";
  }
  return { home, away };
}

export function decodeBasketSc(sc) {
  const n = typeof sc === "number" ? sc : typeof sc === "string" && /^\d{1,9}$/.test(sc) ? Number(sc) : NaN;
  if (!Number.isInteger(n) || n < 0) return { code: 0, side: null, info: null };
  const sideCode = n < 30000 ? Math.floor(n / 10000) : 0;
  const side = sideCode === 1 ? "home" : sideCode === 2 ? "away" : null;
  const code = n % 10000;
  return { code, side, info: BASKET_EVENTS[code] || null };
}

function toNonNegInt(v) {
  const n = typeof v === "string" && /^\d{1,6}$/.test(v) ? Number(v) : v;
  return Number.isInteger(n) && n >= 0 ? n : null;
}

function toPair(arr) {
  if (!Array.isArray(arr) || arr.length !== 2) return null;
  const a = toNonNegInt(arr[0]);
  const b = toNonNegInt(arr[1]);
  return a !== null && b !== null ? [a, b] : null;
}

export function parseBasketStats(updt) {
  const statsObj = updt?.stats && typeof updt.stats === "object" ? updt.stats : {};
  const total = toPair(statsObj.T);
  const quarters = [];
  for (let q = 1; q <= 5; q++) {
    const p = toPair(statsObj[`Q${q}`]);
    if (p) quarters.push({ label: q === 5 ? "PR" : `Q${q}`, home: p[0], away: p[1] });
  }

  const parsed = {};
  if (typeof updt?.stat === "string") {
    for (const part of updt.stat.split("|")) {
      const m = part.match(/^(\d(?:rd| Pts)[^=#]*|[^=#\d][^=]*)=([^:]*):(.*)$/);
      if (!m) continue;
      const a = m[2].split("#");
      const b = m[3].split("#");
      m[1].split("#").forEach((k, i) => {
        const key = k.trim();
        const v1 = Number(a[i]);
        const v2 = Number(b[i]);
        if (key && a[i] !== "" && b[i] !== "" && Number.isFinite(v1) && Number.isFinite(v2)) {
          parsed[key] = [v1, v2];
        }
      });
    }
  }

  const bars = [];
  for (const [k, label, pctMode] of BASKET_STAT_KEYS) {
    if (parsed[k]) {
      bars.push({ key: k, label, pctMode, home: parsed[k][0], away: parsed[k][1] });
    }
  }

  return { total, quarters, bars };
}

export function parseXy(xy) {
  if (typeof xy !== "string") return null;
  const parts = xy.split(",");
  if (parts.length !== 2) return null;
  const x = Number(parts[0]);
  const y = Number(parts[1]);
  if (parts[0].trim() === "" || parts[1].trim() === "" || !Number.isFinite(x) || !Number.isFinite(y)) {
    return null;
  }
  if (x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) return null;
  return { u: Math.max(0.02, Math.min(0.98, x)), v: Math.max(0.04, Math.min(0.96, y)) };
}

export function formatPeriodLabel(pc) {
  const n = toNonNegInt(pc);
  if (n === null || n === 0) return "";
  if (n <= 4) return `${n}Q`;
  return "PR";
}

function formatClock(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export class BasketballTrackerEngine {
  constructor(root, options = {}) {
    this.root = root;
    this.onResize = typeof options.onResize === "function" ? options.onResize : null;
    this.onLog = typeof options.onLog === "function" ? options.onLog : null;
    this.el = (id) => root.querySelector(`[data-ref="${id}"]`);

    this.compact = Boolean(options.compact);

    this.state = {
      home: { name: "Casa", color: DEFAULT_HOME_COLOR, rawColor: null, score: null },
      away: { name: "Visitante", color: DEFAULT_AWAY_COLOR, rawColor: null, score: null },
      pc: 0,
      et: null,
      ball: { u: 0.5, v: 0.5 },
      possession: "home",
      lastScKey: "",
      quarters: [],
      bars: [],
      timeline: [],
      seenCmsIds: new Set(),
      hasLiveUpdate: false,
    };

    this.cardTimer = null;
    this.fsTimer = null;
    this.timeoutTimer = null;
    this.shotTimer = null;
    this.missBounceTimer = null;
    this.ftMoveTimer = null;
    this.jbTimer = null;
    this.boardTimer = null;

    this.stage = new BasketStageSvg(this.el("stageBack"), this.el("stageLed"), this.el("stageHoops"));
    if (options.billboardText) {
      this.stage.setBillboardText(options.billboardText);
    }

    this._bindTabs();
    this._bindResize();
    if (this.compact) {
      this.setCompact(true);
    }
    this._renderClock();
    this._renderStats();
    this._renderTimeline();
    this.moveBall(0.5, 0.5, "home", false);
  }

  _bindTabs() {
    const btns = this.root.querySelectorAll(".tab-btn");
    const panes = this.root.querySelectorAll(".tab-pane");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.compact && btn.classList.contains("active")) {
          this._collapseTabs();
          return;
        }
        btns.forEach((b) => {
          b.classList.remove("active");
          b.setAttribute("aria-selected", "false");
        });
        panes.forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        btn.setAttribute("aria-selected", "true");
        const target = this.el(`pane-${btn.dataset.tab}`);
        if (target) target.classList.add("active");
        this.notifyResize();
      });
    });
  }

  _collapseTabs(notify = true) {
    this.root.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
    });
    this.root.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
    if (notify) this.notifyResize();
  }

  setCompact(on) {
    const next = Boolean(on);
    this.compact = next;
    this.root.classList.toggle("compact", next);
    if (next) {
      this._collapseTabs();
    } else {
      const hasOpen = Boolean(this.root.querySelector(".tab-btn.active"));
      if (!hasOpen) {
        const firstBtn = this.root.querySelector('.tab-btn[data-tab="stats"]');
        const firstPane = this.el("pane-stats");
        firstBtn?.classList.add("active");
        firstBtn?.setAttribute("aria-selected", "true");
        firstPane?.classList.add("active");
      }
      this.notifyResize();
    }
  }

  _bindResize() {
    const sync = () => this.notifyResize();
    if (typeof ResizeObserver === "function") {
      this._ro = new ResizeObserver(sync);
      this._ro.observe(this.root);
    } else {
      window.addEventListener("resize", sync);
    }
    sync();
  }

  notifyResize() {
    if (!this.onResize) return;
    const h = Math.ceil(this.root.getBoundingClientRect().height);
    if (h > 0) this.onResize(h);
  }

  setBillboardText(text) {
    this.stage.setBillboardText(text);
  }

  setBillboardMode(mode = "default", opts = {}, durationMs = 0) {
    clearTimeout(this.boardTimer);
    this.stage.setBillboardMode(mode, opts);
    if (mode !== "default" && durationMs > 0) {
      this.boardTimer = setTimeout(() => {
        this.stage.setBillboardMode("default");
      }, durationMs);
    }
  }

  _applyTeamColors() {
    const { home, away } = resolveBasketColors(this.state.home.rawColor, this.state.away.rawColor);
    this.state.home.color = home;
    this.state.away.color = away;
    this.root.style.setProperty("--home-color", home);
    this.root.style.setProperty("--away-color", away);
  }

  _teamName(side) {
    if (side === "home") return this.state.home.name;
    if (side === "away") return this.state.away.name;
    return "";
  }

  _teamColor(side) {
    if (side === "home") return this.state.home.color;
    if (side === "away") return this.state.away.color;
    return "#FFDF1B";
  }

  _renderClock() {
    const badge = this.el("clockBadge");
    const period = formatPeriodLabel(this.state.pc);
    const clk = this.state.et !== null ? formatClock(this.state.et) : "";
    const text = [period, clk].filter(Boolean).join(" ");
    badge.textContent = text || "AO VIVO";
  }

  _updateCamera(u, v) {
    const x = u * 100;
    const y = v * 100;
    const norm = (x - 50) / 50;
    const cubic = norm * norm * norm * 12;
    const scale = 1.04 + Math.abs(cubic) / 260;
    const tx = Math.max(-18, Math.min(18, -1.35 * cubic));
    const ty = Math.max(-5, Math.min(5, -1.2 * ((y - 50) / 20)));
    const cam = this.el("cameraLayer");
    cam.style.setProperty("--tx", `${tx.toFixed(1)}px`);
    cam.style.setProperty("--ty", `${ty.toFixed(1)}px`);
    cam.style.setProperty("--scale", scale.toFixed(3));
  }

  moveBall(u, v, team, dribble = true, badgeText = "") {
    const cu = Math.max(0.03, Math.min(0.97, u));
    const cv = Math.max(0.05, Math.min(0.95, v));
    this.state.ball = { u: cu, v: cv };
    if (team) this.state.possession = team;

    const pt = this.stage.projectPct(cu, cv);
    const blob = this.el("xyBlob");
    blob.classList.remove("shooting", "bounced");
    blob.classList.toggle("dribble", Boolean(dribble));
    blob.style.setProperty("--bx", `${pt.x.toFixed(2)}%`);
    blob.style.setProperty("--by", `${pt.y.toFixed(2)}%`);

    const col = this._teamColor(this.state.possession);
    blob.style.setProperty("--ball-team-color", col);
    blob.style.setProperty("--ball-team-fg", isLightColor(col) ? "#111318" : "#ffffff");
    const sy = Math.max(0.45, Math.min(0.75, this.stage.aspectAt(cv)));
    this.el("xyRingWrap").style.setProperty("--ball-sy", sy.toFixed(3));
    const rotDeg = ((cu * 28 + cv * 15) * 28).toFixed(1);
    this.el("xyBallSeams").style.setProperty("--ball-rot", `${rotDeg}deg`);

    const pBadge = this.el("xyPlayer");
    if (badgeText) {
      this.el("xyPlayerText").textContent = badgeText;
      pBadge.classList.add("show");
    } else {
      pBadge.classList.remove("show");
    }

    this._updateCamera(cu, cv);
  }

  drawPossession(u, team, visible = true) {
    const poly = this.el("possessionPoly");
    if (!visible || !team) {
      poly.setAttribute("opacity", "0");
      return;
    }
    const pct = Math.max(0.16, Math.min(0.92, u));
    const ptsField =
      team === "home"
        ? [
            [0, 0],
            [pct, 0],
            [Math.min(0.98, pct + 0.08), 0.5],
            [pct, 1],
            [0, 1],
          ]
        : [
            [1, 0],
            [pct, 0],
            [Math.max(0.02, pct - 0.08), 0.5],
            [pct, 1],
            [1, 1],
          ];
    const projected = ptsField
      .map(([fu, fv]) => {
        const p = this.stage.projectPct(fu, fv);
        return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
      })
      .join(" ");
    poly.setAttribute("fill", team === "away" ? "url(#bkAwayGrad)" : "url(#bkHomeGrad)");
    poly.setAttribute("points", projected);
    poly.setAttribute("opacity", "1");
  }

  setTextBar(team, title, eventText, flash = false) {
    const inner = this.el("textBarInner");
    const stripe = this.el("textBarStripe");
    inner.classList.remove("neutral", "home", "away", "flash");
    if (team === "home" || team === "away") {
      inner.classList.add(team);
      stripe.style.display = "block";
      stripe.style.background = this._teamColor(team);
    } else {
      inner.classList.add("neutral");
      stripe.style.display = "none";
    }
    this.el("textBarTeam").textContent = title || "";
    this.el("textBarEvent").textContent = eventText || "";
    if (flash) {
      void inner.offsetWidth;
      inner.classList.add("flash");
    }
  }

  showEventCard(title, sub, icon, accentColor, durationMs = 2400) {
    clearTimeout(this.cardTimer);
    const overlay = this.el("eventCardOverlay");
    const card = this.el("eventCard");
    card.style.setProperty("--card-accent", accentColor || "#FFDF1B");
    this.el("eventCardIcon").textContent = icon || "🏀";
    this.el("eventCardTitle").textContent = title;
    this.el("eventCardSub").textContent = sub || "";
    overlay.classList.add("show");
    if (durationMs > 0) {
      this.cardTimer = setTimeout(() => overlay.classList.remove("show"), durationMs);
    }
  }

  hideOverlays() {
    clearTimeout(this.fsTimer);
    clearTimeout(this.timeoutTimer);
    clearTimeout(this.cardTimer);
    this.el("fsOverlay").classList.remove("show");
    this.el("timeoutOverlay").classList.remove("show");
    this.el("eventCardOverlay").classList.remove("show");
  }

  showFullscreen(title, teamText, icon, bgColor, durationMs = 2800) {
    this.hideOverlays();
    const fs = this.el("fsOverlay");
    fs.style.setProperty("--fs-bg", bgColor || "#171a21");
    fs.style.setProperty("--fs-fg", bgColor && isLightColor(bgColor) ? "#111318" : "#ffffff");
    this.el("fsIcon").textContent = icon || "";
    this.el("fsTitle").textContent = title;
    this.el("fsTeam").textContent = teamText || "";
    fs.classList.add("show");
    if (durationMs > 0) {
      this.fsTimer = setTimeout(() => fs.classList.remove("show"), durationMs);
    }
  }

  showTimeout(side, durationMs = 6000) {
    this.hideOverlays();
    const ov = this.el("timeoutOverlay");
    const col = this._teamColor(side);
    ov.style.setProperty("--timeout-color", col);
    this.el("timeoutTitle").textContent = "PEDIDO DE TEMPO";
    this.el("timeoutTeam").textContent = this._teamName(side) || "Quadra";
    ov.classList.add("show");
    this.setBillboardMode("timeout", { color: col }, durationMs);
    if (durationMs > 0) {
      this.timeoutTimer = setTimeout(() => ov.classList.remove("show"), durationMs);
    }
  }

  triggerJumpBall(label = "BOLA AO ALTO") {
    clearTimeout(this.jbTimer);
    const jb = this.el("jumpBallLayer");
    this.el("jumpBallText").textContent = label;
    jb.classList.remove("active");
    void jb.offsetWidth;
    jb.classList.add("active");
    this.moveBall(0.5, 0.5, this.state.possession, false);
    this.drawPossession(0.5, null, false);
    this.jbTimer = setTimeout(() => jb.classList.remove("active"), 1700);
  }

  triggerShot(side, points, scored) {
    if (!side) return;
    clearTimeout(this.shotTimer);
    clearTimeout(this.missBounceTimer);
    this.hideOverlays();

    const startU = points === 1 ? BASKET_FT_U[side] : this.state.ball.u;
    const startV = points === 1 ? 0.5 : this.state.ball.v;
    const startPt = this.stage.projectPct(startU, startV);
    const rimPt = this.stage.hoopRimPct(side);

    // Trajetória em arco da bola até a cesta
    const midX = (startPt.x + rimPt.x) / 2;
    const arcLift = points === 3 ? 22 : points === 1 ? 14 : 17;
    const midY = Math.min(startPt.y, rimPt.y) - arcLift;
    const trailEl = this.el("shotTrail");
    trailEl.setAttribute("d", `M${startPt.x.toFixed(1)},${startPt.y.toFixed(1)} Q${midX.toFixed(1)},${midY.toFixed(1)} ${rimPt.x.toFixed(1)},${rimPt.y.toFixed(1)}`);
    trailEl.setAttribute("stroke", scored ? "#ffffff" : "#f87171");
    trailEl.classList.remove("fire");
    void trailEl.getBoundingClientRect();
    trailEl.classList.add("fire");

    // Bola voa em arco até o aro
    const blob = this.el("xyBlob");
    blob.classList.remove("dribble", "bounced", "shooting");
    const col = this._teamColor(side);
    blob.style.setProperty("--ball-team-color", col);
    blob.style.setProperty("--ball-team-fg", isLightColor(col) ? "#111318" : "#ffffff");
    blob.style.setProperty("--bx", `${rimPt.x.toFixed(2)}%`);
    blob.style.setProperty("--by", `${rimPt.y.toFixed(2)}%`);
    this.el("xyPlayerText").textContent = this._teamName(side);
    this.el("xyPlayer").classList.add("show");
    void blob.offsetWidth;
    blob.classList.add("shooting");
    this.drawPossession(side === "home" ? 0.88 : 0.12, side, true);
    this._updateCamera(side === "home" ? 0.88 : 0.12, 0.5);

    const resLayer = this.el("shotResultLayer");
    resLayer.classList.remove("scored", "scored-1", "scored-2", "scored-3", "missed");
    resLayer.style.setProperty("--rx", `${rimPt.x.toFixed(2)}%`);
    resLayer.style.setProperty("--ry", `${rimPt.y.toFixed(2)}%`);
    resLayer.style.setProperty("--shot-team-color", col);
    resLayer.style.setProperty("--shot-team-fg", isLightColor(col) ? "#111318" : "#ffffff");
    resLayer.style.setProperty("--pill-ox", side === "home" ? "-145%" : "45%");

    this.shotTimer = setTimeout(() => {
      blob.classList.remove("shooting");
      if (scored) {
        this.stage.swishNet(side);
        this.el("shotScorePill").textContent = `+${points}`;
        void resLayer.offsetWidth;
        resLayer.classList.add("scored", `scored-${points}`);
        const ledLabel = points === 3 ? "CESTA DE 3!" : points === 2 ? "CESTA DE 2!" : "LANCE LIVRE!";
        this.setBillboardMode("score", { color: col, label: ledLabel }, 2600);
        const box = this.el("scoreBox");
        box.classList.remove("bump");
        void box.offsetWidth;
        box.classList.add("bump");
      } else {
        // Rim bounce animation
        const bounce = BASKET_MISS_BOUNCE[side];
        const bPt = this.stage.projectPct(bounce.u, bounce.v);
        const missTrail = this.el("missTrail");
        const mMidX = (rimPt.x + bPt.x) / 2;
        const mMidY = Math.min(rimPt.y, bPt.y) - 10;
        missTrail.setAttribute("d", `M${rimPt.x.toFixed(1)},${rimPt.y.toFixed(1)} Q${mMidX.toFixed(1)},${mMidY.toFixed(1)} ${bPt.x.toFixed(1)},${bPt.y.toFixed(1)}`);
        missTrail.classList.remove("fire");
        void missTrail.getBoundingClientRect();
        missTrail.classList.add("fire");

        blob.classList.add("bounced");
        blob.style.setProperty("--bx", `${bPt.x.toFixed(2)}%`);
        blob.style.setProperty("--by", `${bPt.y.toFixed(2)}%`);
        this.state.ball = { u: bounce.u, v: bounce.v };

        void resLayer.offsetWidth;
        resLayer.classList.add("missed");
      }
      this.missBounceTimer = setTimeout(() => {
        resLayer.classList.remove("scored", "scored-1", "scored-2", "scored-3", "missed");
        blob.classList.remove("bounced");
      }, 1500);
    }, 460);
  }

  _pushTimeline(period, icon, text, teamName = "", render = true) {
    this.state.timeline.unshift({ period, icon, text, teamName });
    if (this.state.timeline.length > 60) this.state.timeline.length = 60;
    if (render) this._renderTimeline();
  }

  _renderTimeline() {
    const list = this.el("timelineList");
    this.el("tlCount").textContent = String(this.state.timeline.length);
    list.textContent = "";
    if (!this.state.timeline.length) {
      const empty = document.createElement("div");
      empty.className = "stat-empty";
      empty.textContent = "Sem lances registrados ainda";
      list.appendChild(empty);
      return;
    }
    for (const item of this.state.timeline) {
      const row = document.createElement("div");
      row.className = "tl-item";
      const p = document.createElement("span");
      p.className = "tl-period";
      p.textContent = item.period || "—";
      const ic = document.createElement("span");
      ic.className = "tl-icon";
      ic.textContent = item.icon || "🏀";
      const desc = document.createElement("div");
      desc.className = "tl-desc";
      desc.textContent = item.text;
      if (item.teamName) {
        const tm = document.createElement("span");
        tm.className = "tl-team";
        tm.textContent = `· ${item.teamName}`;
        desc.appendChild(tm);
      }
      row.append(p, ic, desc);
      list.appendChild(row);
    }
  }

  _renderStats() {
    const qb = this.el("quartersBoard");
    const qs = this.state.quarters;
    if (qs.length > 0) {
      qb.hidden = false;
      qb.textContent = "";
      qb.style.setProperty("--q-cols", String(qs.length + 1));

      const head = document.createElement("div");
      head.className = "qb-row qb-row--head";
      const hName = document.createElement("span");
      hName.textContent = "Períodos";
      head.appendChild(hName);
      for (const q of qs) {
        const c = document.createElement("span");
        c.className = "qb-cell";
        c.textContent = q.label;
        head.appendChild(c);
      }
      const hTot = document.createElement("span");
      hTot.className = "qb-cell qb-cell--tot";
      hTot.textContent = "T";
      head.appendChild(hTot);
      qb.appendChild(head);

      for (const side of ["home", "away"]) {
        const row = document.createElement("div");
        row.className = "qb-row";
        const nm = document.createElement("span");
        nm.className = "qb-name";
        const dot = document.createElement("span");
        dot.className = "qb-dot";
        dot.style.background = this._teamColor(side);
        const tx = document.createElement("span");
        tx.textContent = this._teamName(side);
        nm.append(dot, tx);
        row.appendChild(nm);
        for (const q of qs) {
          const c = document.createElement("span");
          c.className = "qb-cell";
          c.textContent = String(q[side]);
          row.appendChild(c);
        }
        const tot = document.createElement("span");
        tot.className = "qb-cell qb-cell--tot";
        tot.textContent = this.state[side].score !== null ? String(this.state[side].score) : "–";
        row.appendChild(tot);
        qb.appendChild(row);
      }
    } else {
      qb.hidden = true;
    }

    const barsEl = this.el("extraBars");
    barsEl.textContent = "";
    if (!this.state.bars.length) {
      if (!qs.length) {
        const empty = document.createElement("div");
        empty.className = "stat-empty";
        empty.textContent = "Estatísticas disponíveis durante a partida";
        barsEl.appendChild(empty);
      }
      return;
    }

    for (const item of this.state.bars) {
      const wrap = document.createElement("div");
      const head = document.createElement("div");
      head.className = "stat-row-head";
      const fmt = (v) => (item.pctMode === 2 ? `${v}%` : item.pctMode === 1 ? `${Math.round(v * 100)}%` : String(v));
      const b1 = document.createElement("b");
      b1.textContent = fmt(item.home);
      const lbl = document.createElement("span");
      lbl.textContent = item.label;
      const b2 = document.createElement("b");
      b2.textContent = fmt(item.away);
      head.append(b1, lbl, b2);

      const track = document.createElement("div");
      track.className = "bar-track";
      const sum = Math.max(0, item.home) + Math.max(0, item.away);
      const pctH = sum > 0 ? (Math.max(0, item.home) / sum) * 100 : 50;
      const fh = document.createElement("div");
      fh.className = "bar-fill-home";
      fh.style.width = `${pctH.toFixed(1)}%`;
      const fa = document.createElement("div");
      fa.className = "bar-fill-away";
      fa.style.width = `${(100 - pctH).toFixed(1)}%`;
      track.append(fh, fa);
      wrap.append(head, track);
      barsEl.appendChild(wrap);
    }
  }

  applyUpdt(updt) {
    if (!updt || typeof updt !== "object") return;
    if (updt.sp && updt.sp !== "basket") return;

    const prevHomeScore = this.state.home.score;
    const prevAwayScore = this.state.away.score;
    const hadData = this.state.hasLiveUpdate;

    // Times e cores
    const hName = typeof updt.t1?.n === "string" ? updt.t1.n.trim() : "";
    const aName = typeof updt.t2?.n === "string" ? updt.t2.n.trim() : "";
    if (hName) {
      this.state.home.name = hName;
      this.el("homeName").textContent = hName;
    }
    if (aName) {
      this.state.away.name = aName;
      this.el("awayName").textContent = aName;
    }
    const hCol = extractKitColor(updt.t1);
    const aCol = extractKitColor(updt.t2);
    if (hCol) this.state.home.rawColor = hCol;
    if (aCol) this.state.away.rawColor = aCol;
    this._applyTeamColors();

    // Período e relógio
    if (updt.pc !== undefined) {
      const pc = toNonNegInt(updt.pc);
      if (pc !== null) this.state.pc = pc;
    }
    if (updt.et !== undefined && updt.et !== null) {
      const et = toNonNegInt(updt.et);
      if (et !== null) this.state.et = et;
    }
    this._renderClock();

    // Placar, quartos e barras de estatísticas
    const parsed = parseBasketStats(updt);
    if (parsed.total) {
      this.state.home.score = parsed.total[0];
      this.state.away.score = parsed.total[1];
      this.el("homeScore").textContent = String(parsed.total[0]);
      this.el("awayScore").textContent = String(parsed.total[1]);
    }
    if (parsed.quarters.length) this.state.quarters = parsed.quarters;
    if (parsed.bars.length) this.state.bars = parsed.bars;
    this._renderStats();

    // Histórico cms do feed (se presente)
    if (Array.isArray(updt.cms)) {
      let added = false;
      for (const item of updt.cms.slice(-60)) {
        if (!item || typeof item.n !== "string") continue;
        const cid = item.id != null ? String(item.id) : item.n;
        if (this.state.seenCmsIds.has(cid)) continue;
        this.state.seenCmsIds.add(cid);
        if (this.state.seenCmsIds.size > 500) {
          const oldest = this.state.seenCmsIds.values().next().value;
          this.state.seenCmsIds.delete(oldest);
        }
        this._pushTimeline(formatPeriodLabel(this.state.pc), "🏀", item.n, "", false);
        added = true;
      }
      if (added) this._renderTimeline();
    }

    // Coordenadas xy da bola
    const xy = parseXy(updt.xy);
    const decoded = decodeBasketSc(updt.sc);
    const scKey = `${decoded.code}:${decoded.side || ""}:${xy ? `${xy.u.toFixed(2)},${xy.v.toFixed(2)}` : ""}`;
    const isNewEvent = decoded.code > 0 && scKey !== this.state.lastScKey;

    if (xy && (!decoded.info || decoded.info.type === "possession" || decoded.info.type === "rebound")) {
      this.moveBall(xy.u, xy.v, decoded.side || this.state.possession, true, decoded.side ? this._teamName(decoded.side) : "");
      if (decoded.side) this.drawPossession(xy.u, decoded.side, true);
    }

    // Detecta delta de placar mesmo se o sc de cesta não vier
    let inferredScore = null;
    if (hadData && prevHomeScore !== null && prevAwayScore !== null && parsed.total) {
      const dh = parsed.total[0] - prevHomeScore;
      const da = parsed.total[1] - prevAwayScore;
      if (dh >= 1 && dh <= 3 && da === 0) inferredScore = { side: "home", points: dh };
      else if (da >= 1 && da <= 3 && dh === 0) inferredScore = { side: "away", points: da };
    }

    if (isNewEvent && decoded.info) {
      this.state.lastScKey = scKey;
      this._handleEvent(decoded.code, decoded.side, decoded.info, xy, hadData);
    } else if (inferredScore && (!decoded.info || decoded.info.type !== "score")) {
      const label =
        inferredScore.points === 3
          ? "Cesta de 3"
          : inferredScore.points === 2
            ? "Cesta de 2"
            : "Lance livre convertido";
      this.triggerShot(inferredScore.side, inferredScore.points, true);
      this.setTextBar(inferredScore.side, this._teamName(inferredScore.side), label, true);
      this._pushTimeline(formatPeriodLabel(this.state.pc), inferredScore.points === 3 ? "🔥" : "🏀", label, this._teamName(inferredScore.side));
    }

    this.state.hasLiveUpdate = true;
    this.notifyResize();
  }

  _handleEvent(code, side, info, xy, animate) {
    const teamName = this._teamName(side);
    const col = this._teamColor(side);
    const period = formatPeriodLabel(this.state.pc);

    this.setTextBar(side, teamName || "Partida", info.label, true);

    if (info.type === "possession") {
      this.hideOverlays();
      this.setBillboardMode("default");
      const targetU = xy ? xy.u : side === "home" ? 0.66 : 0.34;
      const targetV = xy ? xy.v : 0.5;
      this.moveBall(targetU, targetV, side || this.state.possession, true, teamName);
      this.drawPossession(targetU, side || this.state.possession, true);
      return;
    }

    if (info.type === "score") {
      if (xy) this.state.ball = xy;
      if (animate) {
        this.triggerShot(side || this.state.possession, info.points, true);
      }
      this._pushTimeline(period, info.icon, info.label, teamName);
      return;
    }

    if (info.type === "miss") {
      if (xy) this.state.ball = xy;
      if (animate) {
        this.triggerShot(side || this.state.possession, info.points, false);
      }
      this._pushTimeline(period, info.icon, info.label, teamName);
      return;
    }

    if (info.type === "freethrow_awarded") {
      clearTimeout(this.ftMoveTimer);
      const s = side || this.state.possession;
      if (animate) {
        this.showFullscreen("LANCE LIVRE", this._teamName(s), "🎯", col, 1700);
      }
      this.ftMoveTimer = setTimeout(() => {
        this.moveBall(BASKET_FT_U[s], 0.5, s, true, this._teamName(s));
        this.drawPossession(BASKET_FT_U[s], s, true);
      }, animate ? 1500 : 0);
      this._pushTimeline(period, info.icon, info.label, teamName);
      return;
    }

    if (info.type === "timeout") {
      this.showTimeout(side, 0);
      this._pushTimeline(period, info.icon, info.label, teamName);
      return;
    }

    if (info.type === "timeout_over") {
      this.hideOverlays();
      this.setBillboardMode("default");
      if (animate) this.showEventCard(info.label, teamName, info.icon, col, 1800);
      return;
    }

    if (info.type === "foul" || info.type === "ejection") {
      if (animate) {
        this.showFullscreen(info.label.toUpperCase(), teamName, info.icon, info.type === "ejection" ? "#B91C1C" : col, 2400);
        this.setBillboardMode("foul", { label: info.label.toUpperCase() }, 2400);
      }
      this._pushTimeline(period, info.icon, info.label, teamName);
      return;
    }

    if (info.type === "rebound") {
      this.hideOverlays();
      const s = side || this.state.possession;
      const u = xy ? xy.u : s === "home" ? 0.22 : 0.78;
      const v = xy ? xy.v : 0.5;
      this.moveBall(u, v, s, true, teamName);
      this.drawPossession(u, s, true);
      if (animate) this.showEventCard(info.label, teamName, info.icon, col, 1600);
      return;
    }

    if (info.type === "jumpball") {
      this.hideOverlays();
      if (animate) this.triggerJumpBall(info.label.toUpperCase());
      return;
    }

    if (info.type === "clock_stopped") {
      if (animate) this.showFullscreen(info.label.toUpperCase(), "", info.icon, "#1E293B", 2400);
      return;
    }

    if (info.type === "review") {
      if (animate) {
        this.showFullscreen("REVISÃO DE VÍDEO", teamName, "📺", "#1D4ED8", 3200);
        this.setBillboardMode("review", {}, 3200);
      }
      this._pushTimeline(period, info.icon, info.label, teamName);
      return;
    }

    if (info.type === "start_phase" || info.type === "end_phase") {
      const keep = code === 1083 || code === 1084;
      this.showFullscreen(info.label.toUpperCase(), teamName, info.icon, "#171D28", keep ? 0 : 2800);
      this.setBillboardMode("phase", { label: info.label.toUpperCase() }, keep ? 0 : 2800);
      this.drawPossession(0.5, null, false);
      this._pushTimeline(period, info.icon, info.label, teamName);
      return;
    }

    if (info.type === "early_payout") {
      if (animate) this.showFullscreen("PAGAMENTO ANTECIPADO", teamName, "⭐", "#027B5B", 3500);
      return;
    }

    if (info.type === "card") {
      if (animate) this.showEventCard(info.label, teamName, info.icon, col, 2200);
      this._pushTimeline(period, info.icon, info.label, teamName);
    }
  }
}
