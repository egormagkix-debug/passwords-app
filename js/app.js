import { pickStorage } from "./storage.js";
import { createVault } from "./vault.js";
import { hasMasterPassword, removeMasterPassword } from "./lock.js";
import { mountApp, h } from "./ui.js";
import { mountLock } from "./lock-ui.js";
import { createFullscreen } from "./fullscreen.js";
import { startLight } from "./light.js";

const BG = "#050506";
const raw = window.Telegram?.WebApp;
const tg = raw?.initData ? raw : null; // the script also loads in a plain browser, with empty initData
const at = (v) => Boolean(tg?.isVersionAtLeast?.(v));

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
  fullscreen: createFullscreen(tg),
  haptic(type) {
    if (at("6.1")) tg.HapticFeedback.notificationOccurred(type);
  },
  impact() {
    if (at("6.1")) tg.HapticFeedback.impactOccurred("medium");
  },
  onSheetChange(open) {
    if (!at("6.1")) return;
    open ? tg.BackButton.show() : tg.BackButton.hide();
  },
};

const root = document.getElementById("app");
const storage = pickStorage();

// The app opens straight to the list, with no password screen. Records saved
// while a password was still in use are encrypted with it, so it is asked one
// last time to turn them back into plain records; after that, never again.
try {
  if (await hasMasterPassword(storage)) {
    await mountLock(root, {
      mode: "remove",
      submit: (password) => removeMasterPassword(storage, password),
      onError: () => hooks.haptic("error"),
    });
  }
  const app = await mountApp(root, createVault(storage), hooks);
  if (at("6.1")) tg.BackButton.onClick(() => app.closeSheet());
} catch (err) {
  root.replaceChildren(
    h("div", { class: "empty" }, h("strong", {}, "Не удалось открыть хранилище"), String(err.message || err)),
  );
}
