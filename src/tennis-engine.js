// Live Tennis Match Tracker engine (pt-BR UI labels), 100% SVG + CSS (zero canvas).
// Consumes structured live match update payloads and drives court animations, set scoreboard, and stats.

import { TennisStageSvg, SURFACES, isLightColor } from "./tennis-stage-svg.js";

const DEFAULT_P1_COLOR = "#2ECC71";
const DEFAULT_P2_COLOR = "#FFDF1B";

export const TENNIS_EVENTS = {
  1113: { type: "serve", label: "Saque", icon: "🎾" },
  1114: { type: "point", label: "Ponto", icon: "🎾" },
  1115: { type: "fault_or_point", label: "Ponto", icon: "🎾" },
  1116: { type: "double_fault", label: "Dupla falta", icon: "❌" },
  1117: { type: "ace", label: "Ace", icon: "⚡" },
  1118: { type: "break_point", label: "Break point", icon: "🔥" },
  1119: { type: "game", label: "Game", icon: "🏆" },
  1120: { type: "stats", label: "Estatística", icon: "📊" },
  1121: { type: "let", label: "Let no 1º saque", icon: "🔁" },
  1122: { type: "let", label: "Let no 2º saque", icon: "🔁" },
  1123: { type: "end_match", label: "Fim de jogo", icon: "🏆" },
  1124: { type: "end_set", label: "Fim do set", icon: "🏁" },
  1125: { type: "tiebreak_point", label: "Ponto no tie-break", icon: "⚡" },
  1126: { type: "medical", label: "Atendimento médico", icon: "🏥" },
  1127: { type: "rain", label: "Interrompido pela chuva", icon: "🌧️" },
  1128: { type: "point", label: "Ponto", icon: "🎾" },
  1129: { type: "challenge_ok", label: "Desafio aceito", icon: "✅" },
  1130: { type: "challenge_fail", label: "Desafio negado", icon: "❌" },
  1134: { type: "start_set", setNum: "1º", label: "1º set", icon: "🎾" },
  1135: { type: "start_set", setNum: "2º", label: "2º set", icon: "🎾" },
  1136: { type: "start_set", setNum: "3º", label: "3º set", icon: "🎾" },
  1137: { type: "start_set", setNum: "4º", label: "4º set", icon: "🎾" },
  1138: { type: "start_set", setNum: "FINAL", label: "Set final", icon: "🔥" },
};

const TENNIS_STAT_KEYS = [
  ["Aces", "Aces", 0],
  ["Double Faults", "Duplas faltas", 0],
  ["Win % 1st Serve", "Pontos no 1º saque", 2],
  ["Win % 2nd Serve", "Pontos no 2º saque", 2],
  ["Break Point Conversions", "Break points", 2],
  ["Total Points Won", "Total de pontos", 0],
];

export function formatTennisPoint(v) {
  if (v === 50 || v === "50" || v === "A" || v === "AD") return "V";
  if (v === undefined || v === null || v === "") return "0";
  return String(v);
}

// Paridade igualdade (Deuce) vs vantagem (Ad) — mesma regra do painel e do tênis oficial
export function isDeuceCourt(p1, p2) {
  const parity = (v) => (v % 2 === 1) !== (v === 40);
  return parity(Number(p1) || 0) === parity(Number(p2) || 0);
}

export function decodeTennisSc(sc) {
  const n = typeof sc === "number" ? sc : typeof sc === "string" && /^\d{1,9}$/.test(sc) ? Number(sc) : NaN;
  if (!Number.isInteger(n) || n < 0) return { code: 0, side: null, info: null };
  const sideCode = n < 30000 ? Math.floor(n / 10000) : 0;
  const side = sideCode === 1 ? "home" : sideCode === 2 ? "away" : null;
  const code = n % 10000;
  return { code, side, info: TENNIS_EVENTS[code] || null };
}

export function detectSurface(updt) {
  const text = `${updt?.cmp_name || ""} ${updt?.league || ""} ${updt?.surface || ""}`.toLowerCase();
  if (/\b(clay|saibro|roland garros|monte[\s-]?carlo|madrid|rome|roma|barcelona|buenos aires|rio open|hamburg)\b/.test(text)) {
    return "clay";
  }
  if (/\b(grass|grama|wimbledon|halle|queen'?s|eastbourne|mallorca|stuttgart|s-hertogenbosch)\b/.test(text)) {
    return "grass";
  }
  return "hard";
}

function toPair(arr) {
  if (!Array.isArray(arr) || arr.length !== 2) return null;
  const a = Number(arr[0]);
  const b = Number(arr[1]);
  if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0) return null;
  return [a, b];
}

export function parseTennisUpdt(updt) {
  const stats = updt?.stats && typeof updt.stats === "object" ? updt.stats : {};
  const turn = toPair(stats.TURN);
  const points = toPair(stats.POINTS);
  const sets = [];
  for (let i = 1; i <= 5; i++) {
    const s = toPair(stats[`S${i}`]);
    if (s) sets.push({ home: s[0], away: s[1] });
  }
  const server = turn ? (turn[0] > 0 ? "home" : turn[1] > 0 ? "away" : null) : null;

  const parsed = {};
  if (typeof updt?.stat === "string") {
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

  const bars = [];
  for (const [k, label, pctMode] of TENNIS_STAT_KEYS) {
    if (parsed[k]) {
      bars.push({ key: k, label, pctMode, home: parsed[k][0], away: parsed[k][1] });
    }
  }

  return { server, points, sets, bars };
}

export class TennisTrackerEngine {
  constructor(root, options = {}) {
    this.root = root;
    this.onResize = typeof options.onResize === "function" ? options.onResize : null;
    this.el = (id) => root.querySelector(`[data-ref="${id}"]`);

    this.compact = Boolean(options.compact);

    this.state = {
      home: { name: "Jogador 1", color: DEFAULT_P1_COLOR },
      away: { name: "Jogador 2", color: DEFAULT_P2_COLOR },
      server: "home",
      points: [0, 0],
      sets: [],
      bars: [],
      timeline: [],
      seenCmsIds: new Set(),
      lastScKey: "",
      surface: options.surface || "hard",
      hasLiveUpdate: false,
    };

    this.fsTimer = null;
    this.suTimer = null;
    this.letTimer = null;
    this.shotTimer = null;
    this.boardTimer = null;

    this.stage = new TennisStageSvg(
      this.el("stageBack"),
      this.el("stageLed"),
      this.el("stageNet"),
      this.state.surface
    );
    this._applySurfaceVars(this.state.surface);

    if (options.billboardText) {
      this.stage.setBillboardText(options.billboardText);
    }

    this._bindTabs();
    this._bindResize();
    if (this.compact) {
      this.setCompact(true);
    }
    this._renderScoreboard();
    this._renderStats();
    this._renderTimeline();
    this.positionForServe("home", true);
  }

  _applySurfaceVars(surfaceName) {
    const s = Object.hasOwn(SURFACES, surfaceName) ? SURFACES[surfaceName] : SURFACES.hard;
    this.root.style.setProperty("--su-bg", s.scoreBg);
    this.root.style.setProperty("--su-fg", s.scoreFg);
    this.root.style.setProperty("--cone-color", s.accent);
    this.root.style.setProperty("--accent", s.accent);
  }

  setSurface(surfaceName) {
    if (!Object.hasOwn(SURFACES, surfaceName)) return;
    this.state.surface = surfaceName;
    this.stage.setSurface(surfaceName);
    this._applySurfaceVars(surfaceName);
    this.stage.highlightServe(this.state.server, isDeuceCourt(this.state.points[0], this.state.points[1]));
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

  _playerName(side) {
    if (side === "home") return this.state.home.name;
    if (side === "away") return this.state.away.name;
    return "";
  }

  _playerColor(side) {
    if (side === "home") return this.state.home.color;
    if (side === "away") return this.state.away.color;
    return "#FFDF1B";
  }

  _updateCamera(u, v) {
    const x = u * 100;
    const norm = (x - 50) / 50;
    const cubic = norm * norm * norm * 10;
    const scale = 1.03 + Math.abs(cubic) / 260;
    const tx = Math.max(-16, Math.min(16, -1.2 * cubic));
    const ty = Math.max(-5, Math.min(5, -1.1 * ((v * 100 - 50) / 20)));
    const cam = this.el("cameraLayer");
    cam.style.setProperty("--tx", `${tx.toFixed(1)}px`);
    cam.style.setProperty("--ty", `${ty.toFixed(1)}px`);
    cam.style.setProperty("--scale", scale.toFixed(3));
  }

  _serveCoords(server, isDeuce) {
    // Home (esquerda) saca em u=0.02; Away (direita) saca em u=0.98
    // Deuce: direita do sacador (home -> baixo v=0.73, away -> cima v=0.27)
    const fromU = server === "home" ? 0.02 : 0.98;
    const fromV = (server === "home") === Boolean(isDeuce) ? 0.73 : 0.27;
    const targetU = server === "home" ? 0.71 : 0.29;
    const targetV = (server === "home") === Boolean(isDeuce) ? 0.31 : 0.69;
    return { fromU, fromV, targetU, targetV };
  }

  positionForServe(server, isDeuce, showCone = true) {
    if (!server) return;
    const { fromU, fromV, targetU, targetV } = this._serveCoords(server, isDeuce);
    this.stage.highlightServe(server, isDeuce);

    const pt = this.stage.projectPct(fromU, fromV);
    const tgt = this.stage.projectPct(targetU, targetV);

    const blob = this.el("xyBlob");
    blob.classList.remove("flying", "ace-shot");
    blob.classList.add("bouncing");
    blob.style.setProperty("--bx", `${pt.x.toFixed(2)}%`);
    blob.style.setProperty("--by", `${pt.y.toFixed(2)}%`);
    const col = this._playerColor(server);
    blob.style.setProperty("--ball-team-color", col);
    blob.style.setProperty("--ball-team-fg", isLightColor(col) ? "#111318" : "#ffffff");
    const sy = Math.max(0.42, Math.min(0.72, this.stage.aspectAt(fromV)));
    this.el("xyRingWrap").style.setProperty("--ball-sy", sy.toFixed(3));

    const pBadge = this.el("xyPlayer");
    this.el("xyPlayerText").textContent = this._playerName(server);
    pBadge.classList.add("show");

    const anchor = this.el("coneAnchor");
    if (showCone) {
      const angDeg = (Math.atan2((tgt.y - pt.y) * 0.56, tgt.x - pt.x) * 180) / Math.PI;
      anchor.style.left = `${pt.x.toFixed(2)}%`;
      anchor.style.top = `${pt.y.toFixed(2)}%`;
      this.el("conePersp").style.setProperty("--cone-sy", sy.toFixed(3));
      this.el("coneSvg").style.transform = `rotate(${angDeg.toFixed(1)}deg)`;
      anchor.classList.add("visible");
    } else {
      anchor.classList.remove("visible");
    }

    this._updateCamera(fromU, fromV);
  }

  animateShot({ server, winner, isDeuce, kind = "point" }) {
    clearTimeout(this.shotTimer);
    const s = server || this.state.server || "home";
    const { fromU, fromV, targetU, targetV } = this._serveCoords(s, isDeuce);

    let destU = targetU;
    let destV = targetV;
    if (kind === "let" || kind === "fault") {
      destU = 0.5;
      destV = (fromV + targetV) / 2;
    } else if (kind === "point" && winner && winner !== s) {
      // Devolvedor vence o ponto: bola vai para o fundo da quadra do sacador
      destU = s === "home" ? 0.14 : 0.86;
      destV = isDeuce ? 0.28 : 0.72;
    }

    const p0 = this.stage.projectPct(fromU, fromV);
    const p1 = this.stage.projectPct(destU, destV);

    this.el("coneAnchor").classList.remove("visible");

    // Trajetória luminosa da bola (parábola sobre a rede)
    const midX = (p0.x + p1.x) / 2;
    const midY = Math.min(p0.y, p1.y) - (kind === "ace" ? 11 : 17);
    const d = `M${p0.x.toFixed(1)},${p0.y.toFixed(1)} Q${midX.toFixed(1)},${midY.toFixed(1)} ${p1.x.toFixed(1)},${p1.y.toFixed(1)}`;
    for (const ref of ["shotPath", "shotPathGlow"]) {
      const node = this.el(ref);
      node.setAttribute("d", d);
      node.setAttribute("stroke", kind === "fault" ? "#f87171" : kind === "ace" ? "#D8F032" : "#4EE6CA");
      node.classList.remove("fire");
      void node.getBoundingClientRect();
      node.classList.add("fire");
    }

    const blob = this.el("xyBlob");
    blob.classList.remove("bouncing", "flying", "ace-shot");
    blob.style.setProperty("--bx", `${p1.x.toFixed(2)}%`);
    blob.style.setProperty("--by", `${p1.y.toFixed(2)}%`);
    void blob.offsetWidth;
    blob.classList.add("flying");
    if (kind === "ace") blob.classList.add("ace-shot");
    this._updateCamera(destU, destV);

    const delay = kind === "ace" ? 280 : 440;
    this.shotTimer = setTimeout(() => {
      blob.classList.remove("flying", "ace-shot");
      if (kind === "let" || kind === "fault") {
        this.stage.shakeNet();
      }
      const pulse = this.el("impactPulse");
      pulse.style.setProperty("--ix", `${p1.x.toFixed(2)}%`);
      pulse.style.setProperty("--iy", `${p1.y.toFixed(2)}%`);
      pulse.style.setProperty("--impact-color", kind === "fault" ? "#f87171" : kind === "ace" ? "#D8F032" : "#4EE6CA");
      pulse.classList.remove("pulse", "ace");
      void pulse.offsetWidth;
      pulse.classList.add(kind === "ace" ? "ace" : "pulse");
    }, delay);
  }

  triggerLet(label = "LET") {
    clearTimeout(this.letTimer);
    const node = this.el("letLabel");
    node.textContent = label;
    node.classList.remove("show");
    void node.offsetWidth;
    node.classList.add("show");
    this.letTimer = setTimeout(() => node.classList.remove("show"), 1300);
  }

  showScoreUpdate(title, p1Val, p2Val, changedSide = null, durationMs = 1700) {
    clearTimeout(this.suTimer);
    const ov = this.el("scoreUpdateOverlay");
    this.el("suTitle").textContent = title;
    this.el("suName1").textContent = this.state.home.name;
    this.el("suName2").textContent = this.state.away.name;
    const v1 = this.el("suVal1");
    const v2 = this.el("suVal2");
    v1.textContent = p1Val;
    v2.textContent = p2Val;
    v1.classList.remove("rolled");
    v2.classList.remove("rolled");
    void ov.offsetWidth;
    if (changedSide === "home") v1.classList.add("rolled");
    if (changedSide === "away") v2.classList.add("rolled");
    ov.classList.add("show");
    if (durationMs > 0) {
      this.suTimer = setTimeout(() => ov.classList.remove("show"), durationMs);
    }
  }

  hideOverlays() {
    clearTimeout(this.fsTimer);
    clearTimeout(this.suTimer);
    this.el("fsOverlay").classList.remove("show", "mode-ace", "mode-left", "mode-right", "mode-bp");
    this.el("rainOverlay").classList.remove("show");
    this.el("scoreUpdateOverlay").classList.remove("show");
  }

  showFullscreen({ title, player = "", sub = "", accent = "#FFDF1B", bg = "#131823", mode = "left", durationMs = 2600 }) {
    this.hideOverlays();
    const fs = this.el("fsOverlay");
    fs.style.setProperty("--fs-bg", bg);
    fs.style.setProperty("--fs-accent", accent);
    fs.style.setProperty("--fs-fg", isLightColor(bg) ? "#111318" : "#ffffff");
    this.el("fsTitle").textContent = title;
    this.el("fsShadowText").textContent = mode === "ace" ? title : "";
    this.el("fsPlayer").textContent = player;
    this.el("fsSub").textContent = sub;
    fs.classList.add("show", `mode-${mode}`);
    if (durationMs > 0) {
      this.fsTimer = setTimeout(() => {
        fs.classList.remove("show", "mode-ace", "mode-left", "mode-right", "mode-bp");
      }, durationMs);
    }
  }

  setTextBar(side, title, eventText, flash = false) {
    const inner = this.el("textBarInner");
    const stripe = this.el("textBarStripe");
    inner.classList.remove("neutral", "home", "away", "flash");
    if (side === "home" || side === "away") {
      inner.classList.add(side);
      stripe.style.display = "block";
      stripe.style.background = this._playerColor(side);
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

  _renderScoreboard(changedSide = null) {
    this.el("p1Name").textContent = this.state.home.name;
    this.el("p2Name").textContent = this.state.away.name;
    this.el("serveDot1").classList.toggle("serving", this.state.server === "home");
    this.el("serveDot2").classList.toggle("serving", this.state.server === "away");

    const p1SetsEl = this.el("p1Sets");
    const p2SetsEl = this.el("p2Sets");
    p1SetsEl.textContent = "";
    p2SetsEl.textContent = "";
    const lastIdx = this.state.sets.length - 1;
    this.state.sets.forEach((s, idx) => {
      const c1 = document.createElement("span");
      c1.className = `ts-set-cell${idx === lastIdx ? " current" : s.home > s.away ? " won" : ""}`;
      c1.textContent = String(s.home);
      const c2 = document.createElement("span");
      c2.className = `ts-set-cell${idx === lastIdx ? " current" : s.away > s.home ? " won" : ""}`;
      c2.textContent = String(s.away);
      p1SetsEl.appendChild(c1);
      p2SetsEl.appendChild(c2);
    });

    const p1Pt = this.el("p1Points");
    const p2Pt = this.el("p2Points");
    p1Pt.textContent = formatTennisPoint(this.state.points[0]);
    p2Pt.textContent = formatTennisPoint(this.state.points[1]);
    if (changedSide === "home") {
      p1Pt.classList.remove("bump");
      void p1Pt.offsetWidth;
      p1Pt.classList.add("bump");
    } else if (changedSide === "away") {
      p2Pt.classList.remove("bump");
      void p2Pt.offsetWidth;
      p2Pt.classList.add("bump");
    }

    // Status pill (Set atual / Tie-break)
    const curSet = this.state.sets[lastIdx];
    const isTieBreak = curSet && curSet.home === 6 && curSet.away === 6;
    const setIdx = Math.max(1, this.state.sets.length);
    this.el("statusBadge").textContent = isTieBreak ? `TIE-BREAK · ${setIdx}º SET` : `${setIdx}º SET`;

    // Detecta break point automático no placar (quando recebedor tem 40 com sacador < 40, ou V)
    const alertPill = this.el("alertPill");
    const srvIdx = this.state.server === "home" ? 0 : this.state.server === "away" ? 1 : -1;
    let bpLabel = "";
    if (srvIdx !== -1 && !isTieBreak) {
      const recIdx = 1 - srvIdx;
      const srvPt = this.state.points[srvIdx];
      const recPt = this.state.points[recIdx];
      if ((recPt === 40 && srvPt < 40) || recPt === 50) {
        bpLabel = "BREAK POINT";
      }
    }
    alertPill.textContent = bpLabel;
    alertPill.classList.toggle("show", Boolean(bpLabel));
  }

  _renderStats() {
    const barsEl = this.el("extraBars");
    barsEl.textContent = "";
    if (!this.state.bars.length) {
      const empty = document.createElement("div");
      empty.className = "stat-empty";
      empty.textContent = "Estatísticas disponíveis durante a partida";
      barsEl.appendChild(empty);
      return;
    }

    for (const item of this.state.bars) {
      const wrap = document.createElement("div");
      const head = document.createElement("div");
      head.className = "stat-row-head";
      const fmt = (v) => (item.pctMode === 2 ? `${v}%` : String(v));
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

  _pushTimeline(scoreLabel, icon, text, playerName = "", render = true) {
    this.state.timeline.unshift({ scoreLabel, icon, text, playerName });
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
      const sc = document.createElement("span");
      sc.className = "tl-score";
      sc.textContent = item.scoreLabel || "—";
      const ic = document.createElement("span");
      ic.className = "tl-icon";
      ic.textContent = item.icon || "🎾";
      const desc = document.createElement("div");
      desc.className = "tl-desc";
      desc.textContent = item.text;
      if (item.playerName) {
        const tm = document.createElement("span");
        tm.className = "tl-team";
        tm.textContent = `· ${item.playerName}`;
        desc.appendChild(tm);
      }
      row.append(sc, ic, desc);
      list.appendChild(row);
    }
  }

  _currentScoreLabel() {
    const last = this.state.sets[this.state.sets.length - 1];
    if (!last) return `${formatTennisPoint(this.state.points[0])}-${formatTennisPoint(this.state.points[1])}`;
    return `${last.home}-${last.away}`;
  }

  applyUpdt(updt) {
    if (!updt || typeof updt !== "object") return;
    if (updt.sp && updt.sp !== "tennis") return;

    const hadData = this.state.hasLiveUpdate;
    const prevPoints = [...this.state.points];
    const prevServer = this.state.server;

    // Superfície (auto-detecção se vier nome do torneio/superfície)
    if (updt.cmp_name || updt.league || updt.surface) {
      const detected = detectSurface(updt);
      if (detected !== this.state.surface) this.setSurface(detected);
    }

    const hName = typeof updt.t1?.n === "string" ? updt.t1.n.trim() : "";
    const aName = typeof updt.t2?.n === "string" ? updt.t2.n.trim() : "";
    if (hName) this.state.home.name = hName;
    if (aName) this.state.away.name = aName;

    const parsed = parseTennisUpdt(updt);
    if (parsed.server) this.state.server = parsed.server;
    if (parsed.sets.length) this.state.sets = parsed.sets;
    if (parsed.points) this.state.points = parsed.points;
    if (parsed.bars.length) this.state.bars = parsed.bars;

    let pointWinner = null;
    if (hadData && parsed.points) {
      if (parsed.points[0] !== prevPoints[0] && parsed.points[1] === prevPoints[1]) pointWinner = "home";
      else if (parsed.points[1] !== prevPoints[1] && parsed.points[0] === prevPoints[0]) pointWinner = "away";
    }

    this._renderScoreboard(pointWinner);
    this._renderStats();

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
        this._pushTimeline(this._currentScoreLabel(), "🎾", item.n, "", false);
        added = true;
      }
      if (added) this._renderTimeline();
    }

    const decoded = decodeTennisSc(updt.sc);
    const scKey = `${decoded.code}:${decoded.side || ""}:${this.state.points.join("-")}:${this.state.sets.map((s) => `${s.home}-${s.away}`).join("/")}`;
    const isNewEvent = decoded.code > 0 && scKey !== this.state.lastScKey;

    if (isNewEvent && decoded.info) {
      this.state.lastScKey = scKey;
      this._handleEvent(decoded.code, decoded.side, decoded.info, prevServer, hadData);
    } else if (hadData && pointWinner) {
      // Ponto detectado só pela mudança de POINTS
      const deuce = isDeuceCourt(prevPoints[0], prevPoints[1]);
      this.animateShot({ server: this.state.server, winner: pointWinner, isDeuce: deuce, kind: "point" });
      this.showScoreUpdate(
        "PONTO",
        formatTennisPoint(this.state.points[0]),
        formatTennisPoint(this.state.points[1]),
        pointWinner,
        1500
      );
      this.setTextBar(pointWinner, this._playerName(pointWinner), "Ponto", true);
    } else if (!hadData) {
      const deuce = isDeuceCourt(this.state.points[0], this.state.points[1]);
      this.positionForServe(this.state.server, deuce, true);
      this.setTextBar(this.state.server, this._playerName(this.state.server), "No saque", false);
    }

    this.state.hasLiveUpdate = true;
    this.notifyResize();
  }

  _handleEvent(code, side, info, prevServer, animate) {
    const actor = side || this.state.server;
    const playerName = this._playerName(actor);
    const col = this._playerColor(actor);
    const deuce = isDeuceCourt(this.state.points[0], this.state.points[1]);
    const scoreTag = this._currentScoreLabel();
    const slideMode = actor === "away" ? "right" : "left";

    this.setTextBar(actor, playerName || "Quadra", info.label, true);

    if (info.type === "serve") {
      this.hideOverlays();
      this.setBillboardMode("default");
      this.positionForServe(actor || this.state.server, deuce, true);
      return;
    }

    if (info.type === "ace") {
      if (animate) {
        this.animateShot({ server: actor, winner: actor, isDeuce: deuce, kind: "ace" });
        this.showFullscreen({
          title: "ACE!",
          player: playerName,
          sub: `${formatTennisPoint(this.state.points[0])} - ${formatTennisPoint(this.state.points[1])}`,
          accent: "#D8F032",
          bg: "#121E18",
          mode: "ace",
          durationMs: 2600,
        });
        this.setBillboardMode("ace", {}, 2600);
      }
      this._pushTimeline(scoreTag, info.icon, "Ace", playerName);
      return;
    }

    if (info.type === "double_fault") {
      if (animate) {
        this.animateShot({ server: actor, winner: null, isDeuce: deuce, kind: "fault" });
        this.showFullscreen({
          title: "DUPLA FALTA",
          player: playerName,
          sub: `${formatTennisPoint(this.state.points[0])} - ${formatTennisPoint(this.state.points[1])}`,
          accent: "#F87171",
          bg: "#241216",
          mode: slideMode,
          durationMs: 2600,
        });
        this.setBillboardMode("fault", {}, 2600);
      }
      this._pushTimeline(scoreTag, info.icon, "Dupla falta", playerName);
      return;
    }

    if (info.type === "let") {
      if (animate) {
        this.animateShot({ server: actor, winner: null, isDeuce: deuce, kind: "let" });
        this.triggerLet("LET");
      }
      return;
    }

    if (info.type === "point" || info.type === "fault_or_point" || info.type === "tiebreak_point") {
      const title = info.type === "tiebreak_point" ? "TIE-BREAK" : "PONTO";
      if (animate) {
        this.animateShot({ server: this.state.server, winner: actor, isDeuce: deuce, kind: "point" });
        this.showScoreUpdate(
          title,
          formatTennisPoint(this.state.points[0]),
          formatTennisPoint(this.state.points[1]),
          actor,
          1600
        );
      }
      return;
    }

    if (info.type === "break_point") {
      if (animate) {
        this.showFullscreen({
          title: "BREAK POINT",
          player: playerName,
          sub: `${formatTennisPoint(this.state.points[0])} - ${formatTennisPoint(this.state.points[1])}`,
          accent: "#FFDF1B",
          bg: "#231E10",
          mode: "bp",
          durationMs: 2400,
        });
        this.setBillboardMode("breakpoint", { label: "BREAK POINT" }, 2400);
      }
      this._pushTimeline(scoreTag, info.icon, "Break point", playerName);
      return;
    }

    if (info.type === "game") {
      const brokeServe = Boolean(prevServer && actor && actor !== prevServer);
      const title = brokeServe ? "QUEBRA DE SAQUE" : "GAME";
      if (animate) {
        this.showFullscreen({
          title,
          player: playerName,
          sub: scoreTag,
          accent: col,
          bg: "#131823",
          mode: slideMode,
          durationMs: 2800,
        });
        this.setBillboardMode("game", { color: col, label: title }, 2800);
      }
      this._pushTimeline(scoreTag, info.icon, title === "GAME" ? "Game" : "Quebra de saque", playerName);
      return;
    }

    if (info.type === "start_set") {
      if (animate) {
        this.showFullscreen({
          title: info.label.toUpperCase(),
          player: `${this.state.home.name} × ${this.state.away.name}`,
          accent: "#4EE6CA",
          bg: "#101925",
          mode: "bp",
          durationMs: 2600,
        });
        this.setBillboardMode("set", { color: "#1E3A5F", label: info.label.toUpperCase() }, 2600);
      }
      this._pushTimeline(scoreTag, info.icon, info.label);
      return;
    }

    if (info.type === "end_set") {
      this.showFullscreen({
        title: "FIM DO SET",
        player: playerName || `${this.state.home.name} × ${this.state.away.name}`,
        sub: scoreTag,
        accent: col,
        bg: "#141B26",
        mode: slideMode,
        durationMs: 3200,
      });
      this.setBillboardMode("set", { color: col, label: "FIM DO SET" }, 3200);
      this._pushTimeline(scoreTag, info.icon, "Fim do set", playerName);
      return;
    }

    if (info.type === "end_match") {
      const setsSummary = this.state.sets.map((s) => `${s.home}-${s.away}`).join("  ");
      this.showFullscreen({
        title: "GAME, SET E PARTIDA",
        player: playerName,
        sub: setsSummary,
        accent: "#FFDF1B",
        bg: "#121A24",
        mode: "ace",
        durationMs: 0,
      });
      this.setBillboardMode("match", { color: col, label: "VITÓRIA!" }, 0);
      this._pushTimeline(scoreTag, info.icon, "Fim de jogo", playerName);
      return;
    }

    if (info.type === "challenge_ok" || info.type === "challenge_fail") {
      const ok = info.type === "challenge_ok";
      if (animate) {
        this.showFullscreen({
          title: info.label.toUpperCase(),
          player: playerName,
          accent: ok ? "#2ECC71" : "#F87171",
          bg: ok ? "#10241A" : "#261216",
          mode: slideMode,
          durationMs: 2800,
        });
        this.setBillboardMode("challenge", { accepted: ok }, 2800);
      }
      this._pushTimeline(scoreTag, info.icon, info.label, playerName);
      return;
    }

    if (info.type === "medical") {
      this.showFullscreen({
        title: "ATENDIMENTO MÉDICO",
        player: playerName,
        accent: "#38BDF8",
        bg: "#111C28",
        mode: "bp",
        durationMs: 0,
      });
      this.setBillboardMode("alert", { label: "ATENDIMENTO MÉDICO" }, 0);
      this._pushTimeline(scoreTag, info.icon, info.label, playerName);
      return;
    }

    if (info.type === "rain") {
      this.hideOverlays();
      this.el("rainTitle").textContent = "INTERROMPIDO PELA CHUVA";
      this.el("rainOverlay").classList.add("show");
      this.setBillboardMode("alert", { label: "CHUVA" }, 0);
      this._pushTimeline(scoreTag, info.icon, info.label);
      return;
    }

    if (info.type === "stats" && animate) {
      const aces = this.state.bars.find((b) => b.key === "Aces");
      if (aces) {
        this.showScoreUpdate("ACES", String(aces.home), String(aces.away), null, 2200);
      }
    }
  }
}
