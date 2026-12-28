// Telegram's own full-screen mode for the mini app on a computer. It stays inside
// Telegram because a separate browser window cannot read the saved entries.
// Returns null (no button) on phones, in an old Telegram and in a plain browser.
const DESKTOP = ["tdesktop", "macos", "weba", "webk", "web", "unigram"];

export function createFullscreen(tg) {
  if (!tg || !DESKTOP.includes(tg.platform) || !tg.isVersionAtLeast?.("8.0")) return null;
  return {
    isOn: () => Boolean(tg.isFullscreen),
    open: () => tg.requestFullscreen(),
    onChange: (fn) => tg.onEvent("fullscreenChanged", fn),
  };
}
