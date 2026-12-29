// Soccer iframe bridge: receives host messages via postMessage with strict origin validation.

import { MatchTrackerEngine } from "./tracker-engine.js";
import { isAllowedOrigin } from "./origin-check.js";

const CHANNEL = "inplay-widget";

export function bootIframeWidget(root) {
  const params = new URLSearchParams(window.location.search);
  const initialBillboard = params.get("billboard") || "";

  let parentOrigin = "";
  let lastHeight = 0;

  const postToParent = (payload) => {
    if (window.parent === window || !parentOrigin) return;
    window.parent.postMessage({ source: CHANNEL, ...payload }, parentOrigin);
  };

  const engine = new MatchTrackerEngine(root, {
    billboardText: initialBillboard,
    onResize(height) {
      if (height !== lastHeight) {
        lastHeight = height;
        postToParent({ type: "resize", height });
      }
    },
  });

  window.addEventListener("message", (event) => {
    if (window.parent !== window && event.source !== window.parent) return;
    if (!isAllowedOrigin(event, window.location.href)) return;
    const data = event.data;
    if (!data || data.source !== CHANNEL) return;

    if (data.type === "init") {
      parentOrigin = event.origin;
      if (typeof data.billboardText === "string") {
        engine.setBillboardText(data.billboardText);
      }
      if (typeof data.compact === "boolean") engine.setCompact(data.compact);
      postToParent({ type: "ready" });
      lastHeight = 0;
      engine.notifyResize();
      return;
    }

    if (data.type === "config") {
      if (typeof data.billboardText === "string") {
        engine.setBillboardText(data.billboardText);
      }
      if (typeof data.compact === "boolean") engine.setCompact(data.compact);
      return;
    }

    if (data.type === "feed" && data.payload) {
      engine.handleMessage(data.payload);
      return;
    }

    if (data.type === "updt" && data.payload) {
      engine.applyUpdt(data.payload);
      return;
    }

    if (data.type === "standings") {
      engine.setStandings(data.payload);
    }
  });

  // When opened directly outside an iframe, derive compact mode from viewport width.
  if (window.parent === window && typeof window.matchMedia === "function") {
    const compactQuery = window.matchMedia("(max-width: 600px)");
    engine.setCompact(compactQuery.matches);
    compactQuery.addEventListener?.("change", (e) => engine.setCompact(e.matches));
  }

  return engine;
}
