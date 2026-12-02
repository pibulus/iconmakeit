// ===================================================================
// storageScope.js — isolate each hatched pet's soul in localStorage.
// ===================================================================
//
// Studio uses the legacy base keys verbatim ("studio" scope) so existing
// browser state keeps working seamlessly. Hatched pets at /pet/<id> use
// "pet:<fnv1a8>" so every hatched critter gets its own independent stat
// sheet, Hebbian memory, diary, fascination, human dossier, and chat log.

let currentScope = "studio";
const listeners = new Set();

export function fnv1a8(input) {
  let hash = 0x811c9dc5;
  const s = String(input || "");
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function normalizeScope(scopeId) {
  const s = String(scopeId || "").trim();
  if (!s || s === "studio") return "studio";
  if (s.startsWith("pet:") && /^pet:[0-9a-f]{8}$/.test(s)) return s;
  return `pet:${fnv1a8(s)}`;
}

export function setSoulScope(scopeId) {
  const next = normalizeScope(scopeId);
  const changed = next !== currentScope;
  currentScope = next;
  if (changed) {
    for (const cb of listeners) {
      try {
        cb(currentScope);
      } catch {
        /* ignore */
      }
    }
  }
  return currentScope;
}

export function getSoulScope() {
  return currentScope;
}

export function scopedKey(baseKey) {
  return currentScope === "studio" ? baseKey : `${baseKey}:${currentScope}`;
}

export function onScopeChange(cb) {
  if (typeof cb === "function") listeners.add(cb);
  return () => listeners.delete(cb);
}
