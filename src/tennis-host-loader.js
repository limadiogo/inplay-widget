// ESM loader for the live tennis match tracker iframe.
// Supports imperative pushUpdate calls, court surface selection, and optional SSE streaming.

import { isSameOrigin } from "./origin-check.js";

const CHANNEL = "inplay-widget";
const IFRAME_FILE = "./inplay-widget-tennis.html";
const COMPACT_MEDIA = "(max-width: 600px)";
const MAX_IFRAME_HEIGHT = 4000;
const RETRY_INITIAL_MS = 2000;
const RETRY_MAX_MS = 30000;
const EVENT_SOURCE_CLOSED = 2;

export function mountTennis(container, options = {}) {
  const iframeUrl = options.iframeUrl
    ? new URL(options.iframeUrl, import.meta.url)
    : new URL(IFRAME_FILE, import.meta.url);
  if (
    (iframeUrl.protocol !== "https:" && iframeUrl.protocol !== "http:") ||
    iframeUrl.origin === "null"
  ) {
    throw new Error(`[inplay-widget] Invalid iframeUrl protocol: "${iframeUrl.protocol}"`);
  }
  const iframeOrigin = iframeUrl.origin;
  const billboardText =
    typeof options.billboardText === "string"
      ? options.billboardText
      : typeof options.config?.billboardText === "string"
        ? options.config.billboardText
        : "";
  const surface =
    typeof options.surface === "string"
      ? options.surface
      : typeof options.config?.surface === "string"
        ? options.config.surface
        : "";
  const explicitCompact = typeof options.compact === "boolean" ? options.compact : null;

  const iframe = document.createElement("iframe");
  iframe.className = "widget__iframe";
  if (typeof window !== "undefined" && iframeOrigin !== window.location.origin) {
    iframe.setAttribute("sandbox", "allow-scripts allow-same-origin");
  }
  iframe.src = iframeUrl.href;
  iframe.title = "Live Tennis Match Tracker";
  iframe.setAttribute("scrolling", "no");
  iframe.style.cssText =
    "display:block;width:100%;height:420px;border:0;background:#13161c;position:absolute;inset:0 auto auto 0;visibility:hidden";

  container.textContent = "";
  container.appendChild(iframe);

  let ready = false;
  let closed = false;
  let retryDelay = RETRY_INITIAL_MS;
  let retryTimer = null;
  let es = null;
  const queue = [];

  const postToIframe = (msg) => {
    if (closed || !iframe.contentWindow) return;
    if (!ready && msg.type !== "init") {
      if (queue.length < 256) queue.push(msg);
      return;
    }
    iframe.contentWindow.postMessage({ ...msg, source: CHANNEL }, iframeOrigin);
  };

  const flushQueue = () => {
    while (queue.length > 0 && ready && !closed) {
      const next = queue.shift();
      iframe.contentWindow?.postMessage({ ...next, source: CHANNEL }, iframeOrigin);
    }
  };

  const onMessage = (event) => {
    if (closed || event.source !== iframe.contentWindow) return;
    if (!isSameOrigin(event, iframeUrl.href)) return;
    const data = event.data;
    if (!data || data.source !== CHANNEL) return;

    if (data.type === "ready") {
      ready = true;
      iframe.style.position = "static";
      iframe.style.visibility = "visible";
      container.classList.add("widget--mounted");
      flushQueue();
      options.onReady?.();
      return;
    }

    if (data.type === "resize" && Number.isFinite(data.height) && data.height > 100) {
      const height = Math.min(Math.ceil(data.height), MAX_IFRAME_HEIGHT);
      iframe.style.height = `${height}px`;
      options.onResize?.(height);
    }
  };

  window.addEventListener("message", onMessage);

  const compactQuery =
    explicitCompact === null && typeof window.matchMedia === "function"
      ? window.matchMedia(COMPACT_MEDIA)
      : null;
  const isCompact = () => (explicitCompact !== null ? explicitCompact : Boolean(compactQuery?.matches));
  const onCompactChange = () => postToIframe({ type: "config", compact: isCompact() });
  compactQuery?.addEventListener?.("change", onCompactChange);

  iframe.addEventListener("load", () => {
    if (closed) return;
    const initMsg = { type: "init", billboardText, compact: isCompact() };
    if (surface) initMsg.surface = surface;
    postToIframe(initMsg);
  });

  if (typeof options.sseUrl === "string" && options.sseUrl.trim()) {
    const sseUrl = options.sseUrl.trim();
    const openStream = typeof options.openStream === "function" ? options.openStream : (u) => new EventSource(u);

    const connect = () => {
      const src = openStream(sseUrl);
      src.onopen = () => {
        retryDelay = RETRY_INITIAL_MS;
      };
      src.onmessage = (e) => {
        retryDelay = RETRY_INITIAL_MS;
        let payload;
        try {
          payload = typeof e.data === "string" ? JSON.parse(e.data) : undefined;
        } catch {
          return;
        }
        if (payload && typeof payload === "object") {
          postToIframe({ type: "updt", payload });
        }
      };
      src.onerror = () => {
        if (closed) return;
        if (src.readyState === EVENT_SOURCE_CLOSED) {
          retryTimer = setTimeout(() => {
            if (!closed) es = connect();
          }, retryDelay);
          retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
        }
      };
      return src;
    };

    es = connect();
  }

  return {
    pushUpdate(payload) {
      if (closed || !payload) return;
      postToIframe({ type: "updt", payload });
    },
    setConfig(config = {}) {
      if (closed || !config || typeof config !== "object") return;
      const safeConfig = { type: "config" };
      if (typeof config.billboardText === "string") safeConfig.billboardText = config.billboardText;
      if (typeof config.compact === "boolean") safeConfig.compact = config.compact;
      if (typeof config.surface === "string") safeConfig.surface = config.surface;
      postToIframe(safeConfig);
    },
    destroy() {
      if (closed) return;
      closed = true;
      clearTimeout(retryTimer);
      if (es) es.close();
      window.removeEventListener("message", onMessage);
      compactQuery?.removeEventListener?.("change", onCompactChange);
      container.classList.remove("widget--mounted");
      iframe.remove();
    },
  };
}
