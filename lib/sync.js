// Household state shared between the two of you.
//  - LocalStore: everything on this phone (take turns swiping).
//  - CloudStore: a Firebase Realtime Database over its REST API + live streaming,
//    so each of you swipes on your own phone. No SDK, no account login.
//
// Both expose: tree (plain object), get(path), set(path, value), subscribe(fn), close().
// Paths are "a/b/c" strings; value null deletes.

const safeKey = k => String(k).replace(/[.#$\[\]\/]/g, "_");
export const keyOf = safeKey;

function setIn(tree, path, value) {
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return value ?? {};
  let node = tree;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof node[parts[i]] !== "object" || node[parts[i]] === null) node[parts[i]] = {};
    node = node[parts[i]];
  }
  const last = parts[parts.length - 1];
  if (value === null || value === undefined) delete node[last];
  else node[last] = value;
  return tree;
}

function getIn(tree, path) {
  return path.split("/").filter(Boolean).reduce((n, k) => (n == null ? undefined : n[k]), tree);
}

class Emitter {
  constructor() { this.subs = new Set(); }
  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  emit(info) { for (const fn of this.subs) fn(info); }
}

function readJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}

export class LocalStore extends Emitter {
  constructor() {
    super();
    this.kind = "local";
    this.tree = readJSON("mm-household", {});
    this.status = "local";
  }
  get(path) { return getIn(this.tree, path); }
  set(path, value) {
    setIn(this.tree, path, value);
    writeJSON("mm-household", this.tree);
    this.emit({ remote: false });
  }
  close() {}
}

export class CloudStore extends Emitter {
  constructor(dbUrl, code) {
    super();
    this.kind = "cloud";
    this.base = `${dbUrl.replace(/\/+$/, "")}/households/${safeKey(code)}`;
    this.cacheKey = `mm-cache-${safeKey(code)}`;
    this.tree = readJSON(this.cacheKey, {});
    this.pending = readJSON("mm-pending", []);
    this.status = "connecting";
    this.connect();
    this.onOnline = () => { this.flush(); if (this.status !== "live") this.connect(); };
    addEventListener("online", this.onOnline);
  }

  connect() {
    this.es?.close();
    const es = (this.es = new EventSource(`${this.base}.json`));
    const apply = (e, patch) => {
      const { path, data } = JSON.parse(e.data);
      const before = JSON.stringify(this.tree);
      if (patch) for (const [k, v] of Object.entries(data || {})) setIn(this.tree, `${path}/${k}`, v);
      else this.tree = path === "/" ? (data ?? {}) : setIn(this.tree, path, data);
      // Re-apply our own unsent writes so they don't flicker away.
      for (const p of this.pending) setIn(this.tree, p.path, p.value);
      this.setStatus("live");
      // Every reconnect re-sends everything; only tell the app when something actually changed.
      if (JSON.stringify(this.tree) === before) return;
      writeJSON(this.cacheKey, this.tree);
      this.emit({ remote: true });
    };
    es.addEventListener("put", e => apply(e, false));
    es.addEventListener("patch", e => apply(e, true));
    es.addEventListener("cancel", () => this.setStatus("denied"));
    es.addEventListener("auth_revoked", () => this.setStatus("denied"));
    es.onerror = () => this.setStatus(navigator.onLine ? "connecting" : "offline");
    es.onopen = () => this.flush();
  }

  setStatus(s) { if (this.status !== s) { this.status = s; this.emit({ status: s }); } }

  get(path) { return getIn(this.tree, path); }

  set(path, value) {
    setIn(this.tree, path, value);
    writeJSON(this.cacheKey, this.tree);
    this.pending = this.pending.filter(p => p.path !== path).concat({ path, value: value ?? null });
    writeJSON("mm-pending", this.pending);
    this.emit({ remote: false });
    this.flush();
  }

  async flush() {
    if (this.flushing || !this.pending.length) return;
    this.flushing = true;
    try {
      while (this.pending.length) {
        const { path, value } = this.pending[0];
        const res = await fetch(`${this.base}/${path}.json`, { method: value === null ? "DELETE" : "PUT", body: value === null ? undefined : JSON.stringify(value) });
        if (res.status === 401 || res.status === 403) { this.setStatus("denied"); break; }
        if (!res.ok) throw new Error(res.status);
        this.pending.shift();
        writeJSON("mm-pending", this.pending);
      }
    } catch {
      setTimeout(() => this.flush(), 5000);
    } finally { this.flushing = false; }
  }

  /** Check the database URL works before switching to it. */
  static async test(dbUrl) {
    const res = await fetch(`${dbUrl.replace(/\/+$/, "")}/households/_ping.json`, { method: "PUT", body: JSON.stringify(Date.now()) });
    if (!res.ok) throw new Error(res.status === 401 || res.status === 403 ? "The database refused the write. Check the rules (see the setup steps)." : `Database replied ${res.status}.`);
    await fetch(`${dbUrl.replace(/\/+$/, "")}/households/_ping.json`, { method: "DELETE" });
  }

  close() { this.es?.close(); removeEventListener("online", this.onOnline); }
}
