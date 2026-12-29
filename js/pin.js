// Six-digit entry code. It guards the way into the app on this Telegram account;
// the records themselves stay as they are, so a forgotten code never costs them.
// Only a salted hash of the code is stored, never the code.
import { toBase64, fromBase64 } from "./crypto.js";

export const PIN_LENGTH = 6;
const PIN_KEY = "pin";
const FAILS_KEY = "pin_fails";
const ITERATIONS = 200000;
const MINUTE = 60000;

// Like on an iPhone: the first wrong tries are free, then the waits grow.
const waitAfter = (n) => (n < 5 ? 0 : n === 5 ? MINUTE : n === 6 ? 5 * MINUTE : n === 7 ? 15 * MINUTE : 60 * MINUTE);

async function hash(pin, salt) {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  return toBase64(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" }, base, 256)));
}

export async function hasPin(storage) {
  return Boolean(await storage.get(PIN_KEY));
}

export async function setPin(storage, pin) {
  if (!new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin)) throw new Error(`Код должен быть из ${PIN_LENGTH} цифр`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await storage.set(PIN_KEY, JSON.stringify({ v: 1, salt: toBase64(salt), hash: await hash(pin, salt) }));
}

const readFails = async (storage) => JSON.parse((await storage.get(FAILS_KEY)) || '{"n":0,"until":0}');

// Milliseconds left until the next try is allowed.
export async function pinWait(storage, now = Date.now()) {
  return Math.max(0, (await readFails(storage)).until - now);
}

// Resolves { ok, wait }. Wrong tries are counted in the storage, so closing the
// app does not reset them.
export async function checkPin(storage, pin, now = Date.now()) {
  const fails = await readFails(storage);
  if (fails.until > now) return { ok: false, wait: fails.until - now };
  const saved = JSON.parse(await storage.get(PIN_KEY));
  if ((await hash(pin, fromBase64(saved.salt))) === saved.hash) {
    if (fails.n) await storage.remove(FAILS_KEY);
    return { ok: true, wait: 0 };
  }
  const n = fails.n + 1;
  const wait = waitAfter(n);
  await storage.set(FAILS_KEY, JSON.stringify({ n, until: wait ? now + wait : 0 }));
  return { ok: false, wait };
}
