// Lock screen: create the password (first run) or enter it, with the lock mascot.
import { h, icon } from "./ui.js";
import { createMascot } from "./mascot.js";

const reducedMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Resolves with whatever `submit(password)` resolves (the CryptoKey) once it succeeds.
export function mountLock(root, { mode, submit, onError }) {
  return new Promise((resolve) => {
    const setup = mode === "setup";
    const mascot = createMascot();
    const field = (placeholder, autocomplete) =>
      h("input", { class: "input", type: "password", placeholder, autocomplete, autocapitalize: "off", spellcheck: false });
    const pw = field(setup ? "Пароль, от 8 символов" : "Пароль", setup ? "new-password" : "current-password");
    const pw2 = setup ? field("Повторите пароль", "new-password") : null;
    const fields = [pw, pw2].filter(Boolean);

    // Eyes follow what happens in the password fields.
    const updateMood = () => {
      const shown = pw.type === "text";
      const focused = fields.includes(document.activeElement);
      const typed = fields.some((f) => f.value);
      if (typed) mascot.setMood(shown ? "peek" : "closed");
      else mascot.setMood(focused ? "look" : "idle");
    };
    for (const f of fields) {
      f.addEventListener("input", updateMood);
      f.addEventListener("focus", updateMood);
      f.addEventListener("blur", () => setTimeout(updateMood));
    }

    const eye = h("button", {
      class: "icon-btn",
      type: "button",
      "aria-label": "Показать пароль",
      onclick: () => {
        const show = pw.type === "password";
        for (const f of fields) f.type = show ? "text" : "password";
        eye.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
        eye.replaceChildren(icon(show ? "eyeOff" : "eye"));
        updateMood();
      },
    }, icon("eye"));
    const error = h("p", { class: "form-error", role: "alert" });
    const label = setup ? "Создать пароль" : "Открыть";
    const button = h("button", { class: "btn primary", type: "submit" }, label);

    const fail = (message) => {
      error.textContent = message;
      mascot.shake();
      onError?.();
    };

    const form = h("form", {
      class: "form",
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        error.textContent = "";
        if (setup && pw.value !== pw2.value) return fail("Пароли не совпадают");
        button.disabled = true;
        button.textContent = setup ? "Создаю…" : "Проверяю…";
        let key;
        try {
          key = await submit(pw.value);
        } catch (err) {
          fail(err.message);
          pw.select();
          button.disabled = false;
          button.textContent = label;
          return;
        }
        mascot.open();
        if (reducedMotion()) {
          await wait(150);
        } else {
          await wait(1450); // key goes in, turns, shackle opens
          section.classList.add("leaving");
          await wait(300);
          root.classList.add("fade-in");
          setTimeout(() => root.classList.remove("fade-in"), 500);
        }
        resolve(key);
      },
    },
      h("div", { class: "input-wrap" }, pw, eye),
      pw2,
      error,
      button,
    );

    const section = h("section", { class: "lock" },
        mascot.el,
        h("h1", { class: "lock-title" }, setup ? "Придумайте пароль" : mode === "remove" ? "Последний раз" : "Пароли"),
        h("p", { class: "lock-text" },
          setup
            ? "Запомните его: если забудете, восстановить записи будет невозможно."
            : mode === "remove"
              ? "Введите пароль один раз — дальше приложение будет открываться без него."
              : "Введите пароль, чтобы открыть записи.",
        ),
        form,
      );
    root.replaceChildren(section);
    pw.focus({ preventScroll: true });
    updateMood();
  });
}
