// Master password: setup, unlock, and the encrypting codec for the vault.
import { deriveKey, encryptString, decryptString, toBase64, fromBase64 } from "./crypto.js";

const META_KEY = "vault_meta";
const ENTRY_PREFIX = "e_";
const CHECK = "ok";
const MIN_LENGTH = 8;

export async function hasMasterPassword(storage) {
  return Boolean(await storage.get(META_KEY));
}

export function makeCodec(key) {
  return {
    encode: async (obj) => encryptString(key, JSON.stringify(obj)),
    decode: async (raw) => JSON.parse(await decryptString(key, raw)),
  };
}

// Entries saved before the password existed are plain JSON; encrypt them in place.
async function encryptPlaintextEntries(storage, key) {
  const keys = (await storage.keys()).filter((k) => k.startsWith(ENTRY_PREFIX));
  for (const k of keys) {
    const raw = await storage.get(k);
    if (raw && raw.trimStart().startsWith("{")) {
      await storage.set(k, await encryptString(key, raw));
    }
  }
}

export async function setupMasterPassword(storage, password) {
  if (String(password).length < MIN_LENGTH) throw new Error(`Пароль должен быть не короче ${MIN_LENGTH} символов`);
  if (await hasMasterPassword(storage)) throw new Error("Пароль уже задан");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt);
  const meta = { v: 1, salt: toBase64(salt), check: await encryptString(key, CHECK) };
  await storage.set(META_KEY, JSON.stringify(meta));
  await encryptPlaintextEntries(storage, key);
  return key;
}

export async function unlock(storage, password) {
  const raw = await storage.get(META_KEY);
  if (!raw) throw new Error("Пароль ещё не задан");
  const meta = JSON.parse(raw);
  const key = await deriveKey(password, fromBase64(meta.salt));
  let ok = false;
  try {
    ok = (await decryptString(key, meta.check)) === CHECK;
  } catch {
    ok = false;
  }
  if (!ok) throw new Error("Неверный пароль");
  await encryptPlaintextEntries(storage, key);
  return key;
}

// Turns the password off: decrypts every entry back to plain JSON, then forgets
// the password. Needs the password once, because the entries are encrypted with it.
// If interrupted, the password is still set and the next unlock finishes the job.
export async function removeMasterPassword(storage, password) {
  const key = await unlock(storage, password); // throws «Неверный пароль»
  const keys = (await storage.keys()).filter((k) => k.startsWith(ENTRY_PREFIX));
  for (const k of keys) {
    const raw = await storage.get(k);
    if (raw && !raw.trimStart().startsWith("{")) await storage.set(k, await decryptString(key, raw));
  }
  await storage.remove(META_KEY);
}
