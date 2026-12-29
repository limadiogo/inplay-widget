// Tennis iframe bridge: receives host messages via postMessage with strict origin validation.

import { TennisTrackerEngine } from "./tennis-engine.js";
import { isAllowedOrigin } from "./origin-check.js";

const CHANNEL = "inplay-widget";

export function bootTennisIframe(root) {
  let parentOrigin = "";
  let lastHeight = 0;

  const postToParent = (payload) => {
    if (window.parent === window || !parentOrigin) return;
    window.parent.postMessage({ source: CHANNEL, ...payload }, parentOrigin);
  };

  const engine = new TennisTrackerEngine(root, {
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
      if (typeof data.compact === "boolean") {
        engine.setCompact(data.compact);
      }
      if (typeof data.surface === "string") {
        engine.setSurface(data.surface);
      }
      postToParent({ type: "ready" });
      lastHeight = 0;
      engine.notifyResize();
      return;
    }

    if (data.type === "config") {
      if (typeof data.billboardText === "string") {
        engine.setBillboardText(data.billboardText);
      }
      if (typeof data.compact === "boolean") {
        engine.setCompact(data.compact);
      }
      if (typeof data.surface === "string") {
        engine.setSurface(data.surface);
      }
      return;
    }

    if (data.type === "updt" && data.payload) {
      engine.applyUpdt(data.payload);
    }
  });

  return engine;
}
