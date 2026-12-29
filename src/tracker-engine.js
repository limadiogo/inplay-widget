// Live Soccer Match Tracker engine (pt-BR UI labels), integrated with the
// pure vector SVG + CSS stage (zero canvas).

import { StageSvg, buildSoccerBallPanels, isLightColor } from "./stage-svg.js";

const DEFAULT_HOME_COLOR = "#E30613";
const DEFAULT_AWAY_COLOR = "#FFDF1B";

const SITUATION_LABELS = {
  safe: "Posse de bola",
  attack: "Ataque",
  danger: "Ataque perigoso",
};

const VAR_REASON_LABELS = {
  goal: "Revisão de gol",
  penalty: "Revisão de pênalti",
  red: "Revisão de cartão vermelho",
  offside: "Revisão de impedimento",
};

const TIMELINE_LABELS = {
  goal: "Gol",
  shot: "Chute",
  shot_on: "Chute no gol",
  shot_off: "Chute para fora",
  corner: "Escanteio",
  freekick: "Falta",
  dfreekick: "Falta perigosa",
  throwin: "Lateral",
  goalkick: "Tiro de meta",
  penalty: "Pênalti",
  yellow: "Cartão amarelo",
  red: "Cartão vermelho",
  offside: "Impedimento",
  substitution: "Substituição",
  var: "VAR",
  var_goal: "VAR — Revisão de gol",
  var_no_goal: "VAR — Gol anulado",
  halftime: "Intervalo",
  fulltime: "Fim de jogo",
};

const TIMELINE_ICONS = {
  goal: "⚽",
  shot: "🎯",
  shot_on: "⚽",
  shot_off: "💨",
  corner: "🚩",
  freekick: "🎯",
  dfreekick: "⚠️",
  throwin: "↗️",
  goalkick: "🥅",
  penalty: "🔴",
  yellow: "🟨",
  red: "🟥",
  offside: "🚩",
  substitution: "🔄",
  var: "📺",
  var_goal: "📺",
  var_no_goal: "✅",
  halftime: "⏱",
  fulltime: "🏁",
};

const EXTRA_STAT_KEYS = [
  ["KP", "Passes-chave", 0],
  ["GS", "Defesas do goleiro", 0],
  ["PA", "Precisão de passes", 1],
  ["CR", "Cruzamentos", 0],
];

function normalizeHexColor(hex) {
  if (typeof hex !== "string") return null;
  const clean = hex.trim().replace(/^#/, "");
  return /^[0-9a-fA-F]{6}$/.test(clean) ? `#${clean}` : null;
}

function normalizeTeam(val, fallback = null) {
  return val === "home" || val === "away" ? val : fallback;
}

function parseHexRgb(hex) {
  const norm = normalizeHexColor(hex);
  if (!norm) return null;
  const n = parseInt(norm.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbDistSq(a, b) {
  if (!a || !b) return Infinity;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return dr * dr + dg * dg + db * db;
}

function isTooDark(hex) {
  const rgb = parseHexRgb(hex);
  return rgb ? rgbDistSq(rgb, [21, 21, 21]) < 4200 : true;
}

function isNear(hexA, hexB) {
  return rgbDistSq(parseHexRgb(hexA), parseHexRgb(hexB)) < 6400;
}

export function resolveTeamColors(colors) {
  const hPri = normalizeHexColor(colors?.home?.primary);
  const hSec = normalizeHexColor(colors?.home?.secondary);
  const aPri = normalizeHexColor(colors?.away?.primary);
  const aSec = normalizeHexColor(colors?.away?.secondary);

  const home =
    (hPri && !isTooDark(hPri) ? hPri : hSec && !isTooDark(hSec) ? hSec : hPri) || DEFAULT_HOME_COLOR;

  const awayCandidates = [aPri, aSec].filter(Boolean);
  let away = awayCandidates.find((c) => !isTooDark(c) && !isNear(home, c));
  if (!away) {
    away = !isNear(home, "#148C5C") ? "#148C5C" : !isNear(home, "#FFDF1B") ? "#FFDF1B" : "#FFFFFF";
  }

  return {
    home,
    homeSecondary: hSec || "#FFFFFF",
    away,
    awaySecondary: aSec || "#FFFFFF",
  };
}

export function formatMinute(ev, fallbackClockSec) {
  if (typeof ev.minute === "number" && ev.minute > 0) {
    return ev.added > 0 ? `${ev.minute}+${ev.added}'` : `${ev.minute}'`;
  }
  return `${Math.max(1, Math.floor((fallbackClockSec || 0) / 60))}'`;
}

export function parseUpdtStats(updt) {
  if (!updt || typeof updt !== "object") return null;
  const parsed = {};
  if (typeof updt.stat === "string") {
    for (const part of updt.stat.split("|")) {
      const m = part.match(/^([^=#][^=]*)=([^:]*):(.*)$/);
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
  const st = updt.stats || {};
  const pair = (k, shortKey) => {
    if (parsed[k]) return { home: parsed[k][0], away: parsed[k][1] };
    if (shortKey && Array.isArray(st[shortKey]) && st[shortKey].length >= 2) {
      const h = Number(st[shortKey][0]);
      const a = Number(st[shortKey][1]);
      if (Number.isFinite(h) && Number.isFinite(a)) return { home: h, away: a };
    }
    return null;
  };

  const out = {};
  const attacks = pair("Attacks");
  const danger = pair("Dangerous Attacks");
  const poss = pair("Possession %");
  const onT = pair("On Target");
  const offT = pair("Off Target");
  const corners = pair("CORNER", "c");
  const yellow = pair("YELLOW_CARD", "y");
  const red = pair("RED_CARD", "r");

  if (attacks) out.attacks = attacks;
  if (danger) out.dangerousAttacks = danger;
  if (poss && poss.home + poss.away > 0) out.possession = poss;
  if (onT && offT) {
    out.onTarget = onT;
    out.shots = { home: onT.home + offT.home, away: onT.away + offT.away };
  }
  if (corners) out.corners = corners;
  if (yellow) out.yellow = yellow;
  if (red) out.red = red;

  const extras = [];
  for (const [k, label, pctMode] of EXTRA_STAT_KEYS) {
    if (parsed[k]) extras.push({ key: k, label, pctMode, home: parsed[k][0], away: parsed[k][1] });
  }
  if (extras.length) out.extras = extras;

  return Object.keys(out).length ? out : null;
}

export class MatchTrackerEngine {
  constructor(root, options = {}) {
    this.root = root;
    this.onLog = typeof options.onLog === "function" ? options.onLog : null;
    this.onResize = typeof options.onResize === "function" ? options.onResize : null;

    this.el = (id) => root.querySelector(`[data-ref="${id}"]`);

    this.state = {
      home: { name: "Casa", shortName: "CAS", color: DEFAULT_HOME_COLOR, score: 0 },
      away: { name: "Visitante", shortName: "VIS", color: DEFAULT_AWAY_COLOR, score: 0 },
      clockSec: 0,
      running: false,
      phase: "",
      ball: { u: 0.5, v: 0.5 },
      possession: "home",
      player: "",
      stats: {
        attacks: { home: 0, away: 0 },
        dangerousAttacks: { home: 0, away: 0 },
        possession: { home: 50, away: 50 },
        shots: { home: 0, away: 0 },
        onTarget: { home: 0, away: 0 },
        corners: { home: 0, away: 0 },
        yellow: { home: 0, away: 0 },
        red: { home: 0, away: 0 },
        hasRealAttacks: false,
        extras: [],
      },
      timeline: [],
      seenSeq: new Set(),
      lockUntil: 0,
      persistentCard: false,
      hasSubtitle: false,
    };

    this.cardTimer = null;
    this.fsTimer = null;
    this.shotTimer = null;
    this.boardTimer = null;
    this.compact = false;

    this.stage = new StageSvg(this.el("stageBack"), this.el("stageLed"), this.el("stageGoals"));
    if (options.billboardText) {
      this.stage.setBillboardText(options.billboardText);
    }

    this._bindTabs();
    this._bindResize();
    this._clockInterval = setInterval(() => {
      if (this.state.running) {
        this.state.clockSec += 1;
        this.renderClock();
      }
    }, 1000);

    this.renderClock();
    this.updateStatsUI();
    buildSoccerBallPanels(this.el("xyBallPanels"));
  }

  _log(msg, dim = false) {
    if (this.onLog) this.onLog(msg, dim);
  }

  _selectTab(btn) {
    this._collapseTabs(false);
    btn.classList.add("active");
    btn.setAttribute("aria-selected", "true");
    btn.setAttribute("aria-expanded", "true");
    const target = this.el(`pane-${btn.dataset.tab}`);
    if (target) target.classList.add("active");
    this.notifyResize();
  }

  // All tabs collapsed: initial state in compact mobile mode.
  _collapseTabs(notify = true) {
    this.root.querySelectorAll(".tab-btn").forEach((b) => {
      b.classList.remove("active");
      b.setAttribute("aria-selected", "false");
      b.setAttribute("aria-expanded", "false");
    });
    this.root.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
    if (notify) this.notifyResize();
  }

  // No celular, tocar na aba aberta recolhe; no desktop, uma aba fica sempre aberta.
  _onTab(btn) {
    if (this.compact && btn.classList.contains("active")) this._collapseTabs();
    else this._selectTab(btn);
  }

  // Liga o modo celular (o loader manda a largura da página do host): abas recolhidas. Ao voltar
  // ao desktop sem aba aberta, abre Estatísticas.
  setCompact(on) {
    on = Boolean(on);
    if (this.compact === on) return;
    this.compact = on;
    if (on) this.root.classList.add("compact");
    else this.root.classList.remove("compact");
    if (on) this._collapseTabs();
    else if (!this.root.querySelector(".tab-btn.active")) this._selectTab(this.root.querySelector('.tab-btn[data-tab="stats"]'));
    else this.notifyResize();
  }

  // Classificação: a tabela que o painel do host lê em /live/prematch/soccer/standings
  // ({n, r, t: [[pos, time, J, V, E, D, SG, Pts, lado, zona]], z: [nomes das zonas]}).
  // Sem tabela (null ou formato inválido), a aba some e, se estava aberta, volta a Estatísticas.
  setStandings(data) {
    const btn = this.el("tabStandings");
    const pane = this.el("pane-standings");
    if (!btn || !pane) return;
    const rows = data && Array.isArray(data.t) ? data.t.filter(Array.isArray).slice(0, 100) : [];
    pane.textContent = "";
    if (!rows.length) {
      const wasOpen = btn.classList.contains("active");
      btn.hidden = true;
      if (wasOpen && this.compact) this._collapseTabs();
      else if (wasOpen) this._selectTab(this.root.querySelector('.tab-btn[data-tab="stats"]'));
      return;
    }
    const span = (text, cls) => {
      const e = document.createElement(cls ? "small" : "span");
      if (cls) e.className = cls;
      e.textContent = String(text ?? "");
      return e;
    };
    const title = span(String(data.n ?? "") + (data.r ? " · Rodada " + data.r : ""), "standings-title");
    const table = document.createElement("div");
    for (const row of [["#", "Time", "J", "V", "E", "D", "SG", "Pts"], ...rows]) {
      const [pos, name, j, w, d, l, gd, pts, side, zone] = row;
      const r = document.createElement("div");
      r.className = "standings-row";
      if (table.childElementCount === 0) r.classList.add("head");
      if (side === 1 || side === 2) r.classList.add("s" + side);
      if (Number.isInteger(zone) && zone > 0) r.classList.add("z" + ((zone - 1) % 5));
      for (const v of [pos, name, j, w, d, l, +gd > 0 ? "+" + gd : gd, pts]) r.append(span(v));
      table.append(r);
    }
    pane.append(title, table);
    (Array.isArray(data.z) ? data.z.slice(0, 20) : []).forEach((name, i) => {
      const z = span("", "standings-zone z" + (i % 5));
      z.append(document.createElement("i"), String(name ?? ""));
      pane.append(z);
    });
    btn.hidden = false;
    this.notifyResize();
  }

  _bindTabs() {
    const btns = this.root.querySelectorAll(".tab-btn");
    btns.forEach((btn) => {
      btn.addEventListener("click", () => this._onTab(btn));
    });
  }

  _bindResize() {
    const viewport = this.el("viewport");
    const syncStage = () => {
      const rect = viewport.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        this.stage.resize(rect.width, rect.height);
        this._syncBallAndPossession();
      }
      this.notifyResize();
    };

    if (typeof ResizeObserver === "function") {
      this._ro = new ResizeObserver(syncStage);
      this._ro.observe(this.root);
      this._ro.observe(viewport);
    } else {
      window.addEventListener("resize", syncStage);
    }
    syncStage();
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

  renderClock() {
    const m = Math.floor(this.state.clockSec / 60);
    const s = this.state.clockSec % 60;
    this.el("clockBadge").textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  updateCamera(u, v) {
    const x = u * 100;
    const y = v * 100;
    const norm = (x - 50) / 50;
    const cubic = norm * norm * norm * 14;
    const ty = -1.6 * ((y - 50) / 20);
    // Mantém scale >= 1.04 para que o estádio nunca mostre faixas vazias nas bordas ao mover a câmera.
    const scale = 1.04 + Math.abs(cubic) / 240;
    const tx = Math.max(-22, Math.min(22, -1.5 * cubic));
    const clampedTy = Math.max(-7, Math.min(7, ty));
    const cam = this.el("cameraLayer");
    cam.style.setProperty("--tx", `${tx.toFixed(1)}px`);
    cam.style.setProperty("--ty", `${clampedTy.toFixed(1)}px`);
    cam.style.setProperty("--scale", scale.toFixed(3));
  }

  moveBall(u, v, team, player = null) {
    const cu = Math.max(0.01, Math.min(0.99, u));
    const cv = Math.max(0.01, Math.min(0.99, v));
    this.state.ball = { u: cu, v: cv };
    if (team) this.state.possession = team;
    if (player !== null) this.state.player = player || "";

    const pt = this.stage.projectPct(cu, cv);
    const blob = this.el("xyBlob");
    blob.style.setProperty("--bx", `${pt.x.toFixed(2)}%`);
    blob.style.setProperty("--by", `${pt.y.toFixed(2)}%`);

    const col = this.state.possession === "away" ? this.state.away.color : this.state.home.color;
    blob.style.setProperty("--ball-team-color", col);
    blob.style.setProperty("--ball-team-fg", isLightColor(col) ? "#111318" : "#ffffff");
    const sy = Math.max(0.42, Math.min(0.72, this.stage.aspectAt(cv)));
    this.el("xyRingWrap").style.setProperty("--ball-sy", sy.toFixed(3));
    const rotDeg = ((cu * 80 + cv * 68) * 14).toFixed(1);
    this.el("xyBallPanels").style.setProperty("--ball-rot", `${rotDeg}deg`);

    const pBadge = this.el("xyPlayer");
    if (this.state.player) {
      this.el("xyPlayerText").textContent = this.state.player;
      pBadge.classList.add("show");
    } else {
      pBadge.classList.remove("show");
    }

    this.updateCamera(cu, cv);
  }

  drawPossession(u, team, visible = true) {
    const poly = this.el("possessionPoly");
    this._lastPoss = { u, team, visible };
    if (!visible) {
      poly.setAttribute("opacity", "0");
      return;
    }
    const pct = Math.max(0.12, Math.min(0.94, u));
    const ptsField =
      team === "home"
        ? [
            [0, 0],
            [pct, 0],
            [Math.min(1, pct + 0.085), 0.5],
            [pct, 1],
            [0, 1],
          ]
        : [
            [1, 0],
            [pct, 0],
            [Math.max(0, pct - 0.085), 0.5],
            [pct, 1],
            [1, 1],
          ];

    const projected = ptsField
      .map(([fu, fv]) => {
        const p = this.stage.projectPct(fu, fv);
        return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
      })
      .join(" ");

    poly.setAttribute("fill", team === "away" ? "url(#awayGrad)" : "url(#homeGrad)");
    poly.setAttribute("points", projected);
    poly.setAttribute("opacity", "1");
  }

  _syncBallAndPossession() {
    const pt = this.stage.projectPct(this.state.ball.u, this.state.ball.v);
    const blob = this.el("xyBlob");
    blob.style.setProperty("--bx", `${pt.x.toFixed(2)}%`);
    blob.style.setProperty("--by", `${pt.y.toFixed(2)}%`);
    if (this._lastPoss && this._lastPoss.visible) {
      this.drawPossession(this._lastPoss.u, this._lastPoss.team, true);
    }
  }

  showCone(type, u, v, team) {
    const anchor = this.el("coneAnchor");
    const persp = this.el("conePersp");
    const svg = this.el("coneSvg");
    this.el("coneWide").style.display = type === "wide" ? "block" : "none";
    this.el("coneNarrow").style.display = type === "narrow" ? "block" : "none";
    this.el("coneThrow").style.display = type === "throw" ? "block" : "none";

    const origin = this.stage.projectPct(u, v);
    anchor.style.left = `${origin.x.toFixed(2)}%`;
    anchor.style.top = `${origin.y.toFixed(2)}%`;

    const sy = Math.max(0.45, Math.min(0.85, this.stage.aspectAt(v) * 1.15));
    persp.style.setProperty("--cone-sy", sy.toFixed(3));

    let angleDeg = 0;
    if (type === "throw") {
      angleDeg = v <= 0.5 ? 90 : -90;
    } else {
      const targetU = team === "home" ? 1 : 0;
      const target = this.stage.projectPct(targetU, 0.5);
      // Desfaz o achatamento vertical ao calcular o ângulo para apontar exatamente para a trave.
      angleDeg = (Math.atan2((target.y - origin.y) / sy, target.x - origin.x) * 180) / Math.PI;
    }
    svg.style.transform = `rotate(${angleDeg.toFixed(1)}deg)`;
    anchor.classList.add("visible");
  }

  hideCone() {
    this.el("coneAnchor").classList.remove("visible");
  }

  fireShotTrajectory(u, v, team) {
    clearTimeout(this.shotTimer);
    const origin = this.stage.projectPct(u, v);
    const target = this.stage.goalMouthPct(team);
    const jitterY = (Math.random() - 0.5) * 2.2;
    const ctrlX = (origin.x + target.x) / 2;
    const ctrlY = Math.min(origin.y, target.y) - 9;

    const p = this.el("shotPath");
    p.classList.remove("fire");
    p.setAttribute(
      "d",
      `M ${origin.x.toFixed(2)} ${origin.y.toFixed(2)} Q ${ctrlX.toFixed(2)} ${ctrlY.toFixed(2)} ${target.x.toFixed(2)} ${(target.y + jitterY).toFixed(2)}`
    );
    void p.getBoundingClientRect();
    p.classList.add("fire");
    this.shotTimer = setTimeout(() => p.classList.remove("fire"), 1400);
  }

  triggerStadiumFlashes() {
    const stands = this.el("standsFlashes");
    if (!stands) return;
    stands.style.bottom = `${Math.max(52, 100 - this.stage.standsBottomPct).toFixed(1)}%`;
    const reduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    stands.textContent = "";
    const count = 80;
    for (let i = 0; i < count; i++) {
      const delay = Math.random() * Math.random() * 3200;
      const scale = (50 + Math.random() * 140) / 100;
      const left = Math.random() * 100;
      const top = 12 + Math.random() * 78;
      const f = document.createElement("div");
      f.className = "stadium-flash";
      f.style.left = `${left.toFixed(1)}%`;
      f.style.top = `${top.toFixed(1)}%`;
      f.style.setProperty("--delay", `${delay.toFixed(0)}ms`);
      f.style.setProperty("--scale", scale.toFixed(2));
      f.addEventListener("animationend", () => f.remove(), { once: true });
      setTimeout(() => f.remove(), 4600);
      stands.appendChild(f);
    }
  }

  setTextBar(team, eventText, customSub = null) {
    const safeTeam = normalizeTeam(team);
    this.el("textBar")?.removeAttribute("data-idle");
    const inner = this.el("textBarInner");
    const stripe = this.el("textBarStripe");
    inner.className = `text-bar-inner ${safeTeam || "neutral"}`;
    if (safeTeam === "home") {
      stripe.style.display = "block";
      stripe.style.setProperty("--bar-color", this.state.home.color);
      this.el("textBarTeam").textContent = customSub || this.state.home.name;
    } else if (safeTeam === "away") {
      stripe.style.display = "block";
      stripe.style.setProperty("--bar-color", this.state.away.color);
      this.el("textBarTeam").textContent = customSub || this.state.away.name;
    } else {
      stripe.style.display = "none";
      this.el("textBarTeam").textContent = customSub || "Partida";
    }
    this.el("textBarEvent").textContent = eventText;
  }

  showEventCard({ title, sub, accent, iconKind, iconText, duration = 5600, persistent = false }) {
    clearTimeout(this.cardTimer);
    this.el("eventCardTitle").textContent = title;
    this.el("eventCardSub").textContent = sub || "";

    const iconEl = this.el("eventCardIcon");
    iconEl.textContent = "";
    if (iconKind === "yellow" || iconKind === "red") {
      const rect = document.createElement("div");
      rect.className = `card-rect card-rect--${iconKind}`;
      iconEl.appendChild(rect);
    } else if (iconText) {
      iconEl.textContent = iconText;
    }

    this.el("eventCard").style.setProperty("--card-accent", normalizeHexColor(accent) || "#26ffbe");
    this.el("eventCardOverlay").classList.add("show");
    this.state.persistentCard = !!persistent;

    if (!persistent && duration) {
      this.cardTimer = setTimeout(() => {
        this.el("eventCardOverlay").classList.remove("show");
      }, duration);
    }
  }

  hideEventCard() {
    clearTimeout(this.cardTimer);
    this.state.persistentCard = false;
    this.el("eventCardOverlay").classList.remove("show");
  }

  showFullscreen(title, team, mode, duration = 7200, boardDuration = duration * 2) {
    clearTimeout(this.fsTimer);
    clearTimeout(this.flashTimer);
    const teamObj = team === "away" ? this.state.away : this.state.home;
    const col = teamObj.color;
    const fg = isLightColor(col) ? "#111318" : "#FFFFFF";
    const overlay = this.el("fsOverlay");

    this.el("fsTitle").textContent = title;
    this.el("fsTeam").textContent = teamObj.name;
    overlay.style.setProperty("--fs-glow", col);
    overlay.style.setProperty("--fs-fg", fg);
    overlay.classList.add("show");

    this.setBillboardMode(mode, { teamColor: col, teamShort: teamObj.shortName }, boardDuration);

    if (mode === "goal") {
      this.flashTimer = setTimeout(() => this.triggerStadiumFlashes(), 700);
    }

    this.fsTimer = setTimeout(() => {
      overlay.classList.remove("show");
    }, duration);
  }

  _setDonut(refId, h, a) {
    const total = (h || 0) + (a || 0);
    const pct = total > 0 ? h / total : 0.5;
    const circ = 2 * Math.PI * 14;
    this.el(refId).setAttribute("stroke-dasharray", `${(circ * pct).toFixed(1)} ${circ.toFixed(1)}`);
  }

  updateStatsUI() {
    const st = this.state.stats;
    const posH = Math.round(st.possession.home ?? 50);
    const posA = Math.round(st.possession.away ?? 50);
    this.el("stPosH").textContent = String(posH);
    this.el("stPosA").textContent = String(posA);
    this._setDonut("ringPos", posH, posA);

    const attH = st.attacks.home ?? 0;
    const attA = st.attacks.away ?? 0;
    this.el("stAttH").textContent = String(attH);
    this.el("stAttA").textContent = String(attA);
    this._setDonut("ringAtt", attH, attA);

    const danH = st.dangerousAttacks.home ?? 0;
    const danA = st.dangerousAttacks.away ?? 0;
    this.el("stDanH").textContent = String(danH);
    this.el("stDanA").textContent = String(danA);
    this._setDonut("ringDan", danH, danA);

    this.el("stCorH").textContent = String(st.corners.home ?? 0);
    this.el("stCorA").textContent = String(st.corners.away ?? 0);
    this.el("stYelH").textContent = String(st.yellow.home ?? 0);
    this.el("stYelA").textContent = String(st.yellow.away ?? 0);
    this.el("stRedH").textContent = String(st.red.home ?? 0);
    this.el("stRedA").textContent = String(st.red.away ?? 0);

    const sH = st.shots.home ?? 0;
    const onH = st.onTarget.home ?? 0;
    const sA = st.shots.away ?? 0;
    const onA = st.onTarget.away ?? 0;
    this.el("stShotsH").textContent = `${sH}/${onH}`;
    this.el("stShotsA").textContent = `${sA}/${onA}`;
    const totS = sH + sA;
    this.el("barShotsH").style.width = totS ? `${((sH / totS) * 100).toFixed(1)}%` : "50%";
    this.el("barShotsA").style.width = totS ? `${((sA / totS) * 100).toFixed(1)}%` : "50%";

    this._renderExtraBars();
  }

  _renderExtraBars() {
    const container = this.el("extraBars");
    if (!container) return;
    const extras = this.state.stats.extras || [];
    container.textContent = "";
    for (const row of extras) {
      const wrap = document.createElement("div");
      const head = document.createElement("div");
      head.className = "extra-bar-head";
      const fmt = (v) => (row.pctMode === 1 ? `${Math.round(v * 100)}%` : String(v).replace(".", ","));

      const bH = document.createElement("b");
      bH.textContent = fmt(row.home);
      const lbl = document.createElement("span");
      lbl.textContent = row.label;
      const bA = document.createElement("b");
      bA.textContent = fmt(row.away);
      head.append(bH, lbl, bA);

      const track = document.createElement("div");
      track.className = "bar-track";
      const tot = row.home + row.away;
      const fh = document.createElement("div");
      fh.className = "bar-fill-home";
      fh.style.width = tot > 0 ? `${((row.home / tot) * 100).toFixed(1)}%` : "50%";
      const fa = document.createElement("div");
      fa.className = "bar-fill-away";
      fa.style.width = tot > 0 ? `${((row.away / tot) * 100).toFixed(1)}%` : "50%";
      track.append(fh, fa);

      wrap.append(head, track);
      container.appendChild(wrap);
    }
    this.notifyResize();
  }

  _eventLabel(ev) {
    if (ev.type === "shot") {
      return ev.onTarget ? "Chute no gol" : "Chute para fora";
    }
    if (ev.type === "var") {
      const reason = ev.reason && VAR_REASON_LABELS[ev.reason];
      return reason ? `VAR — ${reason}` : "VAR — Em andamento";
    }
    return TIMELINE_LABELS[ev.type] || ev.type;
  }

  addTimelineItem(ev) {
    if (ev.seq != null && this.state.seenSeq.has(ev.seq)) return;
    if (ev.seq != null) {
      this.state.seenSeq.add(ev.seq);
      if (this.state.seenSeq.size > 500) {
        const oldest = this.state.seenSeq.values().next().value;
        this.state.seenSeq.delete(oldest);
      }
    }

    this.state.timeline.push(ev);
    if (this.state.timeline.length > 60) {
      this.state.timeline.shift();
    }
    this.el("tlCount").textContent = String(this.state.timeline.length);

    const list = this.el("timelineList");
    const item = document.createElement("div");
    item.className = "tl-item";

    const minSpan = document.createElement("span");
    minSpan.className = "tl-min";
    minSpan.textContent = formatMinute(ev, this.state.clockSec);

    const iconSpan = document.createElement("span");
    iconSpan.className = "tl-icon";
    const iconKey = ev.type === "shot" ? (ev.onTarget ? "shot_on" : "shot_off") : ev.type;
    iconSpan.textContent = Object.hasOwn(TIMELINE_ICONS, iconKey) ? TIMELINE_ICONS[iconKey] : "•";

    const textSpan = document.createElement("span");
    textSpan.className = "tl-text";

    const bold = document.createElement("b");
    bold.textContent = this._eventLabel(ev);
    textSpan.appendChild(bold);

    const teamName =
      ev.team === "away" ? this.state.away.name : ev.team === "home" ? this.state.home.name : "";
    const detailParts = [];
    if (ev.type === "substitution" && (ev.playerIn || ev.playerOut)) {
      detailParts.push(`↑ ${ev.playerIn || "—"} · ↓ ${ev.playerOut || "—"}`);
    } else if (ev.player) {
      detailParts.push(ev.player);
    }
    if (teamName) detailParts.push(teamName);

    if (detailParts.length) {
      const sub = document.createElement("span");
      sub.className = "tl-sub";
      sub.textContent = ` — ${detailParts.join(" · ")}`;
      textSpan.appendChild(sub);
    }

    item.append(minSpan, iconSpan, textSpan);
    list.appendChild(item);
    while (list.childElementCount > 60) {
      list.removeChild(list.firstElementChild);
    }
    this.notifyResize();
  }

  _bumpScore() {
    this.el("homeScore").textContent = String(this.state.home.score);
    this.el("awayScore").textContent = String(this.state.away.score);
    const box = this.el("scoreBox");
    box.classList.remove("bump");
    void box.offsetWidth;
    box.classList.add("bump");
  }

  playEvent(ev, isHistory = false) {
    this.addTimelineItem(ev);
    if (isHistory) return;

    const team = normalizeTeam(ev.team);
    const teamObj = team === "away" ? this.state.away : team === "home" ? this.state.home : null;
    const tName = teamObj ? teamObj.name : "Partida";
    const tCol = teamObj ? teamObj.color : "#26ffbe";
    const tShort = teamObj ? teamObj.shortName : "";

    const u = ev.position ? ev.position.x : team === "away" ? 0.25 : 0.75;
    const v = ev.position ? ev.position.y : 0.5;

    this.hideCone();
    this.drawPossession(u, team || "home", false);

    // Normalize generic `shot` events to `shot_on` / `shot_off`
    const kind = ev.type === "shot" ? (ev.onTarget ? "shot_on" : "shot_off") : ev.type;
    const subTeam = ev.player ? `${ev.player} · ${tName}` : tName;

    switch (kind) {
      case "throwin":
        this.state.lockUntil = Date.now() + 2600;
        this.moveBall(u, v, team || "home");
        this.showCone("throw", u, v, team || "home");
        this.setTextBar(team, "Lateral", subTeam);
        break;

      case "freekick":
      case "dfreekick": {
        this.state.lockUntil = Date.now() + 2600;
        const isDangerous = kind === "dfreekick" || (team === "home" ? u >= 0.72 : u <= 0.28);
        this.moveBall(u, v, team || "home");
        this.showCone("narrow", u, v, team || "home");
        this.setTextBar(team, isDangerous ? "Falta perigosa" : "Falta", subTeam);
        break;
      }

      case "corner": {
        this.state.lockUntil = Date.now() + 2800;
        const cx = team === "away" ? 0.01 : 0.99;
        const cy = v > 0.5 ? 0.99 : 0.01;
        if (team) {
          this.state.stats.corners[team] += 1;
          this.updateStatsUI();
        }
        this.moveBall(cx, cy, team || "home");
        this.showCone("wide", cx, cy, team || "home");
        this.setTextBar(team, "Escanteio", subTeam);
        break;
      }

      case "goalkick": {
        this.state.lockUntil = Date.now() + 2500;
        const gx = team === "away" ? 0.94 : 0.06;
        this.moveBall(gx, 0.5, team || "home");
        this.showCone("narrow", gx, 0.5, team || "home");
        this.setTextBar(team, "Tiro de meta", subTeam);
        break;
      }

      case "shot_on":
        this.state.lockUntil = Date.now() + 6050;
        if (team) {
          this.state.stats.shots[team] += 1;
          this.state.stats.onTarget[team] += 1;
          this.updateStatsUI();
        }
        this.moveBall(u, v, team || "home", ev.player || null);
        this.fireShotTrajectory(u, v, team || "home");
        this.setTextBar(team, "Chute no gol", subTeam);
        setTimeout(() => {
          this.showEventCard({
            title: "Chute no gol",
            sub: subTeam,
            accent: tCol,
            iconText: "⚽",
          });
        }, 450);
        break;

      case "shot_off":
        this.state.lockUntil = Date.now() + 5600;
        if (team) {
          this.state.stats.shots[team] += 1;
          this.updateStatsUI();
        }
        this.moveBall(u, v, team || "home", ev.player || null);
        this.setTextBar(team, "Chute para fora", subTeam);
        this.showEventCard({
          title: "Chute para fora",
          sub: subTeam,
          accent: tCol,
          iconText: "💨",
        });
        break;

      case "goal":
        this.state.lockUntil = Date.now() + 8000;
        if (ev.player) {
          this.moveBall(this.state.ball.u, this.state.ball.v, team || "home", ev.player);
        }
        if (team && !ev._scoreAlreadyUpdated) {
          this.state[team].score += 1;
          this._bumpScore();
        }
        this.setTextBar(team, "GOL!", subTeam);
        this.showFullscreen("GOL!", team || "home", "goal", 7600);
        break;

      case "penalty": {
        this.state.lockUntil = Date.now() + 6800;
        const px = team === "away" ? 0.13 : 0.87;
        this.moveBall(px, 0.5, team || "home");
        this.showCone("narrow", px, 0.5, team || "home");
        this.setTextBar(team, "Pênalti", subTeam);
        this.showFullscreen("PÊNALTI", team || "home", "penalty", 6400);
        break;
      }

      case "yellow":
        this.state.lockUntil = Date.now() + 5600;
        if (team) {
          this.state.stats.yellow[team] += 1;
          this.updateStatsUI();
        }
        this.setBillboardMode("yellow", { teamShort: tShort }, 12800);
        this.setTextBar(team, "Cartão amarelo", subTeam);
        this.showEventCard({
          title: "Cartão amarelo",
          sub: subTeam,
          accent: "#f2c230",
          iconKind: "yellow",
        });
        break;

      case "red":
        this.state.lockUntil = Date.now() + 6400;
        if (team) {
          this.state.stats.red[team] += 1;
          this.updateStatsUI();
        }
        this.setBillboardMode("red", { teamShort: tShort }, 14400);
        this.setTextBar(team, "Cartão vermelho", subTeam);
        this.showEventCard({
          title: "Cartão vermelho",
          sub: subTeam,
          accent: "#d8232a",
          iconKind: "red",
        });
        break;

      case "offside":
        this.state.lockUntil = Date.now() + 5600;
        this.moveBall(u, v, team || "home");
        this.setTextBar(team, "Impedimento", subTeam);
        this.showEventCard({
          title: "Impedimento",
          sub: subTeam,
          accent: tCol,
          iconText: "🚩",
        });
        break;

      case "substitution": {
        this.state.lockUntil = Date.now() + 5600;
        const subInfo =
          ev.playerIn || ev.playerOut
            ? `↑ ${ev.playerIn || "—"} · ↓ ${ev.playerOut || "—"}`
            : tName;
        this.setTextBar(team, "Substituição", subInfo);
        this.showEventCard({
          title: "Substituição",
          sub: `${tName}${ev.playerIn || ev.playerOut ? ` — ${subInfo}` : ""}`,
          accent: tCol,
          iconText: "🔄",
        });
        break;
      }

      case "var":
      case "var_goal": {
        this.state.lockUntil = Date.now() + 7000;
        const reasonLbl =
          kind === "var_goal"
            ? "Revisão de gol"
            : (ev.reason && VAR_REASON_LABELS[ev.reason]) || "Em andamento";
        this.setBillboardMode("var", {}, 14400);
        this.setTextBar(null, `VAR — ${reasonLbl}`, tName);
        this.showEventCard({
          title: "Revisão do VAR",
          sub: team ? `${tName} — ${reasonLbl}` : reasonLbl,
          accent: "#3b82f6",
          iconText: "📺",
          duration: 6600,
        });
        break;
      }

      case "var_no_goal":
        this.state.lockUntil = Date.now() + 5600;
        this.setBillboardMode("default");
        this.setTextBar(null, "VAR — Gol anulado", tName);
        this.showEventCard({
          title: "Revisão concluída",
          sub: `${tName} — Gol anulado`,
          accent: "#22c55e",
          iconText: "✅",
        });
        break;

      case "halftime":
      case "fulltime": {
        this.state.lockUntil = Infinity;
        this.state.running = false;
        const lbl = kind === "halftime" ? "Intervalo" : "Fim de jogo";
        this.setTextBar(null, lbl, "Status da partida");
        this.showEventCard({
          title: lbl,
          sub: `${this.state.home.name} ${this.state.home.score} - ${this.state.away.score} ${this.state.away.name}`,
          accent: "#26ffbe",
          iconText: kind === "halftime" ? "⏱" : "🏁",
          persistent: true,
        });
        break;
      }
    }
  }

  applyUpdt(updt) {
    const parsed = parseUpdtStats(updt);
    if (!parsed) return;
    const st = this.state.stats;
    if (parsed.attacks) {
      st.attacks = parsed.attacks;
      st.hasRealAttacks = true;
    }
    if (parsed.dangerousAttacks) {
      st.dangerousAttacks = parsed.dangerousAttacks;
      st.hasRealAttacks = true;
    }
    if (parsed.possession) st.possession = parsed.possession;
    if (parsed.shots) st.shots = parsed.shots;
    if (parsed.onTarget) st.onTarget = parsed.onTarget;
    if (parsed.corners) st.corners = parsed.corners;
    if (parsed.yellow) st.yellow = parsed.yellow;
    if (parsed.red) st.red = parsed.red;
    if (parsed.extras) st.extras = parsed.extras;
    this.updateStatsUI();
  }

  handleMessage(msg) {
    if (!msg || typeof msg !== "object") return;

    if (msg.kind === "reset") {
      this.hideEventCard();
      this.hideCone();
      this.setBillboardMode("default");
      this.state.lockUntil = 0;
      this.state.phase = "";
      this.state.player = "";
      this.state.home.name = msg.home?.name || "Casa";
      this.state.home.shortName = msg.home?.shortName || "CAS";
      this.state.away.name = msg.away?.name || "Visitante";
      this.state.away.shortName = msg.away?.shortName || "VIS";
      this.state.home.score = 0;
      this.state.away.score = 0;

      const resolved = resolveTeamColors(msg.colors);
      this.state.home.color = resolved.home;
      this.state.away.color = resolved.away;

      this.root.style.setProperty("--home-color", resolved.home);
      this.root.style.setProperty("--away-color", resolved.away);
      this.stage.setTeamColors(resolved.home, resolved.homeSecondary, resolved.away, resolved.awaySecondary);

      this.el("homeName").textContent = this.state.home.name;
      this.el("awayName").textContent = this.state.away.name;
      this.el("homeScore").textContent = "0";
      this.el("awayScore").textContent = "0";

      this.state.timeline = [];
      this.state.seenSeq.clear();
      this.el("timelineList").textContent = "";
      this.el("tlCount").textContent = "0";

      this.state.stats = {
        attacks: { home: 0, away: 0 },
        dangerousAttacks: { home: 0, away: 0 },
        possession: { home: 50, away: 50 },
        shots: { home: 0, away: 0 },
        onTarget: { home: 0, away: 0 },
        corners: { home: 0, away: 0 },
        yellow: { home: 0, away: 0 },
        red: { home: 0, away: 0 },
        hasRealAttacks: false,
        extras: [],
      };
      this.updateStatsUI();
      this._log(`RESET: ${this.state.home.name} x ${this.state.away.name}`);
      return;
    }

    if (msg.kind === "subtitle") {
      const badge = this.el("subtitleBadge");
      if (msg.subtitle && msg.subtitle.text) {
        badge.textContent = msg.subtitle.text;
        badge.classList.add("show");
        this.state.hasSubtitle = true;
        this._log(`FAIXA: ${msg.subtitle.text}`);
      } else {
        badge.classList.remove("show");
        this.state.hasSubtitle = false;
      }
      return;
    }

    if (msg.kind === "period") {
      const phase = (msg.phase || "").toLowerCase();
      this.state.phase = phase;
      this._log(`PERÍODO: ${phase}`, true);
      if (phase === "intervalo" || phase === "halftime") {
        this.playEvent({ type: "halftime" }, false);
      } else if (phase === "fim" || phase === "fim-de-jogo" || phase === "encerrado" || phase === "fulltime") {
        this.playEvent({ type: "fulltime" }, false);
      } else {
        this.hideEventCard();
        this.state.lockUntil = 0;
      }
      return;
    }

    if (msg.kind === "state") {
      if (msg.score) {
        const nextH = msg.score.home ?? 0;
        const nextA = msg.score.away ?? 0;
        const changed = nextH !== this.state.home.score || nextA !== this.state.away.score;
        this.state.home.score = nextH;
        this.state.away.score = nextA;
        this.el("homeScore").textContent = String(nextH);
        this.el("awayScore").textContent = String(nextA);
        if (changed) this._bumpScore();
      }
      if (msg.stats) {
        const st = this.state.stats;
        if (msg.stats.possession) st.possession = msg.stats.possession;
        if (msg.stats.shots) st.shots = msg.stats.shots;
        if (msg.stats.onTarget) st.onTarget = msg.stats.onTarget;
        if (msg.stats.corners) st.corners = msg.stats.corners;
        if (msg.stats.yellow) st.yellow = msg.stats.yellow;
        if (msg.stats.red) st.red = msg.stats.red;
        if (msg.stats.attacks) {
          st.attacks = msg.stats.attacks;
          st.hasRealAttacks = true;
        }
        if (msg.stats.dangerousAttacks) {
          st.dangerousAttacks = msg.stats.dangerousAttacks;
          st.hasRealAttacks = true;
        }
        this.updateStatsUI();
      }
      this._log(`ESTADO: ${this.state.home.score}-${this.state.away.score}`, true);
      return;
    }

    if (msg.kind === "event" && msg.event) {
      this._log(
        `LANCE${msg.history ? " [hist]" : ""}: ${msg.event.type} (${msg.event.team || "neutro"}) ${formatMinute(msg.event, this.state.clockSec)}`,
        !!msg.history
      );
      if (!msg.history) this.hideEventCard();
      this.playEvent(msg.event, !!msg.history);
      return;
    }

    if (msg.kind === "tick") {
      if (typeof msg.clock === "number") {
        this.state.clockSec = msg.clock;
        this.renderClock();
      }
      this.state.running = !!msg.running;

      if (this.state.persistentCard && !msg.running) {
        this._log(`TICK (parado) ${msg.clock}s — mantendo card`, true);
        return;
      }
      if (this.state.persistentCard && msg.running) {
        this.hideEventCard();
        this.state.lockUntil = 0;
      }

      const u = msg.ball?.x ?? 0.5;
      const v = msg.ball?.y ?? 0.5;
      const team = normalizeTeam(msg.possession, "home");
      this.moveBall(u, v, team, msg.player || "");

      if (!this.state.stats.hasRealAttacks) {
        if (msg.situation === "attack") {
          this.state.stats.attacks[team] += 1;
          this.updateStatsUI();
        } else if (msg.situation === "danger") {
          this.state.stats.dangerousAttacks[team] += 1;
          this.updateStatsUI();
        }
      }

      if (Date.now() > this.state.lockUntil) {
        this.hideCone();
        this.drawPossession(u, team, true);
        const label = Object.hasOwn(SITUATION_LABELS, msg.situation)
          ? SITUATION_LABELS[msg.situation]
          : "Posse de bola";
        const sub = msg.player
          ? `${msg.player} · ${team === "away" ? this.state.away.name : this.state.home.name}`
          : null;
        this.setTextBar(team, label, sub);
      }
      this._log(`TICK ${msg.clock}s: ${team} ${msg.situation || "-"} (${(u * 100).toFixed(0)}, ${(v * 100).toFixed(0)})`, true);
    }
  }

  destroy() {
    clearInterval(this._clockInterval);
    clearTimeout(this.cardTimer);
    clearTimeout(this.fsTimer);
    clearTimeout(this.flashTimer);
    clearTimeout(this.shotTimer);
    clearTimeout(this.boardTimer);
    if (this._ro) this._ro.disconnect();
    this.stage.destroy();
  }
}
