// «Открыть на весь экран в браузере»: shown only in the mini app on a computer.
// Opens this same page in the browser and hands it access to the records with a
// one-time code (see handOver in sync.js), so there is nothing to sign in to.
import { randomSecret } from "./sync.js";

const DESKTOP = ["tdesktop", "macos", "unigram", "weba", "webk", "web"];

export function createBrowserButton(tg, storage, pageUrl) {
  if (!tg || !DESKTOP.includes(tg.platform)) return null;
  return {
    label: "Открыть на весь экран в браузере",
    // The link opens at once (Telegram allows it only right after a click);
    // the page waits while the hand-over is prepared.
    open() {
      const code = randomSecret();
      tg.openLink(`${pageUrl}#open=${code}`);
      return storage.handOver(code);
    },
  };
}
