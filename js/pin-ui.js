// Entry code screen with round keys, like the iPhone lock screen.
import { h } from "./ui.js";
import { PIN_LENGTH, checkPin, pinWait, setPin } from "./pin.js";

const LOCK = '<svg viewBox="0 0 24 28" width="30" height="35" fill="none" aria-hidden="true"><path class="pin-shackle" d="M7 13V8.5a5 5 0 0 1 10 0V13" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><rect x="3" y="12.5" width="18" height="13.5" rx="3.6" fill="currentColor"/></svg>';
const TITLES = { enter: "Введите код", old: "Введите старый код", fresh: "Придумайте код", repeat: "Повторите код" };
const FRESH_HINT = "6 цифр. Код понадобится при каждом входе";

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const clock = (ms) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

// Resolves once the right code is entered, or a new one is set (setup: true).
export function mountPin(root, storage, { setup = false, onKey, onResult } = {}) {
  return new Promise((resolve) => {
    let step = setup ? "fresh" : "enter"; // enter | old → fresh → repeat
    let typed = "";
    let first = "";
    let busy = false;
    let ticking = 0;

    const lock = h("div", { class: "pin-lock" });
    lock.innerHTML = LOCK;
    const title = h("h1", { class: "pin-title" });
    const dots = h("div", { class: "pin-dots", role: "img" }, Array.from({ length: PIN_LENGTH }, () => h("span")));
    const note = h("p", { class: "pin-note", role: "status" });
    // Keys react when touched, not when released, so fast typing loses nothing.
    const key = (cls, props, act, ...children) => h("button", {
      class: cls, type: "button", ...props,
      onpointerdown: (ev) => ev.button === 0 && act(),
      onclick: (ev) => ev.detail === 0 && act(), // Enter or a screen reader
    }, ...children);
    const digit = (d) => key("pin-key glass", { "aria-label": d }, () => press(d), d);
    const erase = key("pin-side", {}, () => back(), "Удалить");
    const change = h("button", { class: "pin-side pin-change", type: "button", onclick: () => !busy && go(step === "enter" ? "old" : "enter") });
    const pad = h("div", { class: "pin-pad" }, [..."123456789"].map(digit), change, digit("0"), erase);
    const section = h("section", { class: "lock pin" }, lock, title, dots, note, pad);

    function draw() {
      [...dots.children].forEach((el, i) => el.classList.toggle("on", i < typed.length));
      dots.setAttribute("aria-label", `Введено ${typed.length} из ${PIN_LENGTH}`);
      erase.classList.toggle("off", !typed);
    }

    function go(next, text = "") {
      step = next;
      typed = "";
      title.textContent = TITLES[step];
      note.textContent = text || (step === "fresh" ? FRESH_HINT : "");
      change.textContent = step === "enter" ? "Сменить код" : "Отмена";
      change.classList.toggle("off", setup);
      draw();
    }

    function press(d) {
      if (busy || ticking || typed.length >= PIN_LENGTH) return;
      onKey?.();
      if (!typed && step !== "fresh") note.textContent = "";
      typed += d;
      draw();
      if (typed.length === PIN_LENGTH) submit(typed);
    }

    function back() {
      if (busy || !typed) return;
      typed = typed.slice(0, -1);
      draw();
    }

    async function refuse(next, text) {
      onResult?.(false);
      dots.classList.add("shake");
      await pause(420);
      dots.classList.remove("shake");
      go(next, text);
    }

    // Too many wrong tries: the keys are off until the time is up.
    function block(ms) {
      const until = Date.now() + ms;
      section.classList.add("blocked");
      const tick = () => {
        const left = until - Date.now();
        if (left > 0) {
          note.textContent = `Много неверных попыток. Подождите ${clock(left)}`;
          return;
        }
        clearInterval(ticking);
        ticking = 0;
        section.classList.remove("blocked");
        note.textContent = "";
      };
      ticking = setInterval(tick, 500);
      tick();
    }

    async function submit(code) {
      busy = true;
      try {
        await pause(120); // lets the last dot fill
        if (step === "fresh") {
          first = code;
          go("repeat");
        } else if (step === "repeat") {
          if (code !== first) await refuse("fresh", "Коды не совпали, придумайте ещё раз");
          else {
            await setPin(storage, code);
            return await leave();
          }
        } else {
          const { ok, wait } = await checkPin(storage, code);
          if (ok && step === "old") go("fresh");
          else if (ok) return await leave();
          else {
            await refuse(step, "Неверный код");
            if (wait) block(wait);
          }
        }
      } catch (err) {
        await refuse(step === "repeat" ? "fresh" : step, "Не получилось: " + (err.message || err));
      }
      busy = false;
    }

    async function leave() {
      removeEventListener("keydown", onKeyboard);
      onResult?.(true);
      section.classList.add("open");
      await pause(420);
      section.classList.add("leaving");
      await pause(180);
      resolve();
    }

    function onKeyboard(ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (/^\d$/.test(ev.key)) press(ev.key);
      else if (ev.key === "Backspace") back();
    }

    addEventListener("keydown", onKeyboard);
    go(step);
    root.replaceChildren(section);
    if (!setup) pinWait(storage).then((ms) => ms && block(ms)).catch(() => {});
  });
}
