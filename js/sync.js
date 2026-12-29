// Keeps the records in Telegram and on the browser page the same, through a small
// server that only stores ciphertext (supabase/functions/passwords-sync).
//
// One random 32-byte secret lives in Telegram's CloudStorage. From it come the
// record's id on the server, the access token and the encryption key. The server
// never receives the secret itself.
import { encryptString, decryptString, toBase64, fromBase64 } from "./crypto.js";

export const SYNC_URL = "https://egwfiqyvbcjoyilygorj.supabase.co/functions/v1/passwords-sync";
const SECRET_KEY = "sync_secret";
const DIRTY_KEY = "sync_dirty";
const ALL = "*";
const TIMEOUT_MS = 12000;

const synced = (key) => key.startsWith("e_") || key === "categories";
const enc = new TextEncoder();

export const toUrl64 = (bytes) => toBase64(bytes).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
export const fromUrl64 = (s) => fromBase64(s.replaceAll("-", "+").replaceAll("_", "/"));
export const randomSecret = () => toUrl64(crypto.getRandomValues(new Uint8Array(32)));

async function derive(secret) {
  const base = await crypto.subtle.importKey("raw", fromUrl64(secret), "HKDF", false, ["deriveBits", "deriveKey"]);
  const alg = (info) => ({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode("passwords-app/" + info) });
  const bits = async (info) => toUrl64(new Uint8Array(await crypto.subtle.deriveBits(alg(info), base, 256)));
  return {
    id: await bits("id"),
    auth: await bits("auth"),
    key: await crypto.subtle.deriveKey(alg("key"), base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]),
  };
}

export function createApi({ url = SYNC_URL, fetch = globalThis.fetch.bind(globalThis) } = {}) {
  return async (body) => {
    let res;
    try {
      res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch {
      throw new Error("Нет связи с сервером");
    }
    if (res.status === 409) return null;
    if (!res.ok) throw new Error("Сервер не ответил, попробуйте ещё раз");
    return res.json();
  };
}

// The shared copy: { key: value, or null when deleted }.
export async function openRemote(secret, api) {
  const { id, auth, key } = await derive(secret);
  let version = 0;
  let items = {};
  let queue = null; // changes waiting for the next save
  let running = null;

  async function pull() {
    const r = await api({ action: "pull", id, auth });
    version = r.version;
    items = r.data ? JSON.parse(await decryptString(key, r.data)) : {};
    return items;
  }

  async function save(changes) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const next = { ...items, ...changes };
      const r = await api({ action: "push", id, auth, version, data: await encryptString(key, JSON.stringify(next)) });
      if (r) {
        version = r.version;
        items = next;
        return;
      }
      await pull(); // somebody saved in between: put our changes on top of theirs
    }
    throw new Error("Не удалось сохранить, попробуйте ещё раз");
  }

  // Calls made at the same moment are saved together, one request at a time.
  function patch(changes) {
    if (!queue) {
      const mine = (queue = { changes: {}, done: null });
      const before = running;
      mine.done = (async () => {
        await before?.catch(() => {});
        queue = null;
        await save(mine.changes);
      })();
      running = mine.done;
    }
    Object.assign(queue.changes, changes);
    return queue.done;
  }

  return { pull, patch, get items() { return items; }, get empty() { return version === 0; } };
}

// Storage for the browser page: reads the shared copy from memory, saves straight to the server.
export function remoteStorage(remote) {
  return {
    async get(key) { return remote.items[key] ?? null; },
    async set(key, value) { await remote.patch({ [key]: value }); },
    async remove(key) { await remote.patch({ [key]: null }); },
    async keys() { return Object.keys(remote.items).filter((k) => remote.items[k] != null); },
  };
}

// Storage for the mini app: Telegram stays the main copy and works without the server.
// Until the browser button is used for the first time, nothing leaves Telegram.
export function createSyncedStorage(cloud, api) {
  let remote = null;
  let dirty = new Set(); // keys changed here that the server has not confirmed
  let writing = Promise.resolve();

  const saveDirty = () => {
    writing = writing.catch(() => {}).then(() => {
      const list = JSON.stringify([...dirty]);
      return cloud.set(DIRTY_KEY, list.length > 4000 ? JSON.stringify([ALL]) : list);
    });
    return writing;
  };

  async function connect(create) {
    if (remote) return true;
    let secret = await cloud.get(SECRET_KEY);
    if (!secret) {
      if (!create) return false;
      secret = randomSecret();
      await cloud.set(SECRET_KEY, secret);
    }
    dirty = new Set(JSON.parse((await cloud.get(DIRTY_KEY)) || "[]"));
    remote = await openRemote(secret, api);
    return true;
  }

  async function flush() {
    const keys = [...dirty].filter((k) => k !== ALL);
    if (!keys.length) return;
    const changes = Object.fromEntries(await Promise.all(keys.map(async (k) => [k, await cloud.get(k)])));
    await remote.patch(changes);
    // a key changed again meanwhile stays marked
    for (const k of keys) if ((await cloud.get(k)) === changes[k]) dirty.delete(k);
    await saveDirty();
  }

  // Brings both copies together. Returns true when something changed in Telegram.
  // Nothing is ever deleted here unless the other side explicitly deleted it.
  async function sync({ create = false } = {}) {
    if (!(await connect(create))) return false;
    const theirs = await remote.pull();
    const keys = (await cloud.keys()).filter(synced);
    if (dirty.delete(ALL)) for (const k of keys) dirty.add(k);
    let changed = false;
    for (const k of keys) if (!(k in theirs)) dirty.add(k);
    for (const [k, v] of Object.entries(theirs)) {
      if (!synced(k) || dirty.has(k)) continue;
      const own = await cloud.get(k);
      if (own === v) continue;
      if (dirty.has(k)) continue; // edited here just now
      changed = true;
      await (v === null ? cloud.remove(k) : cloud.set(k, v));
    }
    await flush();
    return changed;
  }

  async function write(key, value) {
    if (remote && synced(key)) {
      dirty.add(key);
      await saveDirty();
    }
    await (value === null ? cloud.remove(key) : cloud.set(key, value));
    // in the background: without a connection the key stays marked and is sent next time
    if (remote && synced(key)) flush().catch(() => {});
  }

  return {
    get: (key) => cloud.get(key),
    keys: () => cloud.keys(),
    set: (key, value) => write(key, value),
    remove: (key) => write(key, null),
    // Reads the saved access before the first edit, so that no edit goes unnoticed.
    init: () => connect(false),
    sync,
    // Hands the secret to the browser page that was opened with this one-time code.
    async handOver(code) {
      await sync({ create: true });
      const { id, key } = await derive(code);
      await api({ action: "offer", id, payload: await encryptString(key, await cloud.get(SECRET_KEY)) });
    },
  };
}

// Browser page: waits until Telegram has put the secret on the server and takes it.
export async function receiveSecret(code, api, { tries = 30, pause = 800 } = {}) {
  const { id, key } = await derive(code);
  for (let i = 0; i < tries; i++) {
    const { payload } = await api({ action: "take", id });
    if (payload) return decryptString(key, payload);
    await new Promise((r) => setTimeout(r, pause));
  }
  throw new Error("Ссылка уже не действует");
}
