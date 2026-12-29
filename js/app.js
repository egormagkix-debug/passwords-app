import { pickStorage } from "./storage.js";
import { createVault } from "./vault.js";
import { hasMasterPassword, removeMasterPassword } from "./lock.js";
import { mountApp, h, icon } from "./ui.js";
import { mountLock } from "./lock-ui.js";
import { hasPin } from "./pin.js";
import { mountPin } from "./pin-ui.js";
import { createBrowserButton } from "./browser-button.js";
import { createApi, createSyncedStorage, openRemote, receiveSecret, remoteStorage, SYNC_URL } from "./sync.js";
import { startLight } from "./light.js";

const BG = "#050506";
const BOT_URL = "https://t.me/SolarPasswords_bot";
const SESSION_KEY = "pw_secret";
const raw = window.Telegram?.WebApp;
const tg = raw?.initData ? raw : null; // the script also loads in a plain browser, with empty initData
const at = (v) => Boolean(tg?.isVersionAtLeast?.(v));
const isDev = location.hostname === "localhost";
const api = createApi({ url: isDev ? "/__sync" : SYNC_URL });
const root = document.getElementById("app");
history.scrollRestoration = "manual"; // a reload starts from the top; restoring would catch the cards mid-animation

if (tg) {
  tg.ready();
  tg.expand();
  if (at("6.1")) {
    tg.setHeaderColor(BG);
    tg.setBackgroundColor(BG);
  }
  if (at("7.10")) tg.setBottomBarColor?.(BG);
  if (at("7.7")) tg.disableVerticalSwipes?.();
}

startLight();

const hooks = {
  haptic(type) {
    if (at("6.1")) tg.HapticFeedback.notificationOccurred(type);
  },
  tap() {
    if (at("6.1")) tg.HapticFeedback.impactOccurred("light");
  },
  select() {
    if (at("6.1")) tg.HapticFeedback.selectionChanged?.();
  },
  impact() {
    if (at("6.1")) tg.HapticFeedback.impactOccurred("medium");
  },
  onSheetChange(open) {
    if (!at("6.1")) return;
    open ? tg.BackButton.show() : tg.BackButton.hide();
  },
};

function message(iconName, title, text, ...more) {
  root.replaceChildren(h("div", { class: "empty" }, h("div", { class: "ring glass", "aria-hidden": "true" }, icon(iconName)), h("strong", {}, title), text, ...more));
}

// Runs `refresh` whenever the user comes back to the window.
function onReturn(refresh) {
  let busy = false;
  const run = async () => {
    if (document.hidden || busy) return;
    busy = true;
    try {
      await refresh();
    } catch {
      // no connection: what is on screen stays, the next return tries again
    }
    busy = false;
  };
  document.addEventListener("visibilitychange", run);
  window.addEventListener("focus", run);
  return run;
}

// Mini app. Every fresh start asks for the six-digit code. A minimised mini app
// keeps this page alive, so coming back to it asks nothing; closing it ends the
// page. Records from the time of the old long password are encrypted with it, so
// that one is asked a last time to turn them back into plain records.
async function startMiniApp() {
  const cloud = pickStorage();
  if (await hasMasterPassword(cloud)) {
    await mountLock(root, {
      mode: "remove",
      submit: (password) => removeMasterPassword(cloud, password),
      onError: () => hooks.haptic("error"),
    });
  }
  const storage = createSyncedStorage(cloud, api);
  await storage.init();
  await mountPin(root, cloud, {
    setup: !(await hasPin(cloud)),
    onKey: hooks.tap,
    onResult: (ok) => hooks.haptic(ok ? "success" : "error"),
  });
  hooks.browser = createBrowserButton(tg, storage, location.origin + location.pathname);
  const app = await mountApp(root, createVault(storage), hooks);
  if (at("6.1")) tg.BackButton.onClick(() => app.closeSheet());
  onReturn(async () => {
    if (await storage.sync()) await app.reload();
  })();
}

// Browser page, opened by the button in the mini app. The access lives in this
// tab only: closing the tab closes the records.
async function startBrowserPage() {
  const code = new URLSearchParams(location.hash.slice(1)).get("open");
  let secret = sessionStorage.getItem(SESSION_KEY);
  if (code) {
    history.replaceState(null, "", location.pathname);
    secret = null;
    try {
      secret = await receiveSecret(code, api);
      sessionStorage.setItem(SESSION_KEY, secret);
    } catch (err) {
      return askTelegram("Не получилось открыть", `${err.message}. Нажмите кнопку в Telegram ещё раз`);
    }
  }
  if (!secret) {
    if (isDev) return mountApp(root, createVault(pickStorage()), hooks); // local design preview
    return askTelegram("Откройте через Telegram", "В приложении нажмите значок со стрелками справа вверху");
  }
  const remote = await openRemote(secret, api);
  await remote.pull();
  const app = await mountApp(root, createVault(remoteStorage(remote)), hooks);
  onReturn(async () => {
    await remote.pull();
    await app.reload();
  });
}

const askTelegram = (title, text) => message("lock", title, text, h("a", { class: "btn primary link", href: BOT_URL }, "Открыть Telegram"));

try {
  await (tg ? startMiniApp() : startBrowserPage());
} catch (err) {
  message("lock", "Не удалось открыть записи", String(err.message || err),
    h("button", { class: "btn primary link", type: "button", onclick: () => location.reload() }, "Попробовать снова"));
}
