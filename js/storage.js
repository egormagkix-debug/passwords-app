// Async key-value storage: Telegram CloudStorage inside Telegram, localStorage elsewhere.
// Storage = { get(key): Promise<string|null>, set(key, value), remove(key), keys(): Promise<string[]> }

export function createLocalStorageBackend(ls = globalThis.localStorage, prefix = "tgpw:") {
  return {
    async get(key) {
      return ls.getItem(prefix + key);
    },
    async set(key, value) {
      ls.setItem(prefix + key, value);
    },
    async remove(key) {
      ls.removeItem(prefix + key);
    },
    async keys() {
      const out = [];
      for (let i = 0; i < ls.length; i++) {
        const k = ls.key(i);
        if (k && k.startsWith(prefix)) out.push(k.slice(prefix.length));
      }
      return out;
    },
  };
}

export function createCloudStorageBackend(cloud) {
  const call = (method, ...args) =>
    new Promise((resolve, reject) => {
      cloud[method](...args, (err, result) => (err ? reject(new Error(String(err))) : resolve(result)));
    });
  return {
    async get(key) {
      const v = await call("getItem", key);
      return v === "" || v == null ? null : v;
    },
    async set(key, value) {
      await call("setItem", key, value);
    },
    async remove(key) {
      await call("removeItem", key);
    },
    async keys() {
      return call("getKeys");
    },
  };
}

export function pickStorage(win = globalThis) {
  const tg = win.Telegram?.WebApp;
  if (tg && tg.initData && tg.CloudStorage && tg.isVersionAtLeast?.("6.9")) {
    return createCloudStorageBackend(tg.CloudStorage);
  }
  return createLocalStorageBackend(win.localStorage);
}
