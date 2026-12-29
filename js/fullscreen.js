// The «Открыть на весь экран…» button, only for the mini app on a computer.
// - Telegram's desktop program: opens the app in the browser through Telegram Web.
//   A bare browser page cannot read the saved entries (they live in Telegram's
//   CloudStorage), but Telegram Web runs the same mini app with the same entries.
// - Already in Telegram Web: fills the screen.
// Returns null (no button) on phones, in an old Telegram and in a plain browser.
const PROGRAMS = ["tdesktop", "macos", "unigram"];
const WEB = ["weba", "webk", "web"];
const BOT = "SolarPasswords_bot";

export const BROWSER_URL =
  "https://web.telegram.org/a/#?tgaddr=" + encodeURIComponent(`tg://resolve?domain=${BOT}&startapp=browser`);

export function createFullscreen(tg) {
  if (!tg) return null;
  if (PROGRAMS.includes(tg.platform)) {
    return { label: "Открыть на весь экран в браузере", isOn: () => false, open: () => tg.openLink(BROWSER_URL), onChange() {} };
  }
  if (!WEB.includes(tg.platform) || !tg.isVersionAtLeast?.("8.0")) return null;
  return {
    label: "Открыть на весь экран",
    isOn: () => Boolean(tg.isFullscreen),
    open: () => tg.requestFullscreen(),
    onChange: (fn) => tg.onEvent("fullscreenChanged", fn),
  };
}
