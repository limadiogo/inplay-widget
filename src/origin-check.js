// Origin validation for postMessage (uses the Origin API with URL fallback).

const BUILD_ALLOWED_ORIGINS = [];

function extractUrlString(candidate) {
  if (typeof candidate === "string") return candidate;
  if (typeof MessageEvent !== "undefined" && candidate instanceof MessageEvent) {
    return candidate.origin;
  }
  if (candidate === globalThis) {
    return globalThis.location?.href ?? "";
  }
  return candidate?.href ?? "";
}

function extractOrigin(candidate) {
  try {
    return Origin.from(candidate);
  } catch (err) {
    if (typeof MessageEvent !== "undefined" && candidate instanceof MessageEvent) {
      return Origin.from(candidate.origin);
    }
    throw err;
  }
}

export function isSameOrigin(candidate, referenceUrl) {
  try {
    if ("Origin" in globalThis && typeof Origin.from === "function") {
      return extractOrigin(candidate).isSameOrigin(Origin.from(referenceUrl));
    }
    const candidateUrl = new URL(extractUrlString(candidate));
    const trustedUrl = new URL(referenceUrl);
    return candidateUrl.origin !== "null" && candidateUrl.origin === trustedUrl.origin;
  } catch {
    return false;
  }
}

export function parseAllowedOrigins(raw) {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw !== "string") return [];
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function matchesOriginPattern(parsed, pattern) {
  if (typeof pattern !== "string") return false;
  const trimmed = pattern.trim();
  if (!trimmed) return false;

  const wildcardMatch = trimmed.match(/^(https?):\/\/\*\.([^/:]+)(?::(\d+))?$/i);
  if (wildcardMatch) {
    const scheme = `${wildcardMatch[1].toLowerCase()}:`;
    const baseDomain = wildcardMatch[2].toLowerCase();
    const port = wildcardMatch[3] ?? "";
    if (!baseDomain || baseDomain.includes("*")) return false;
    return (
      parsed.protocol === scheme &&
      parsed.port === port &&
      parsed.hostname.toLowerCase().endsWith(`.${baseDomain}`) &&
      parsed.hostname.length > baseDomain.length + 1
    );
  }

  try {
    const allowedUrl = new URL(trimmed);
    return allowedUrl.origin !== "null" && parsed.origin === allowedUrl.origin;
  } catch {
    return false;
  }
}

export function isAllowedOrigin(
  candidate,
  selfHref = globalThis.location?.href ?? "",
  allowedOrigins = BUILD_ALLOWED_ORIGINS
) {
  if (selfHref && isSameOrigin(candidate, selfHref)) {
    return true;
  }
  const patterns = parseAllowedOrigins(allowedOrigins);
  if (patterns.length === 0) return false;
  try {
    const parsed = new URL(extractUrlString(candidate));
    if (parsed.origin === "null") return false;
    return patterns.some((pattern) => matchesOriginPattern(parsed, pattern));
  } catch {
    return false;
  }
}
