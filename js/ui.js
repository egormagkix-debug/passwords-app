// Main screen: category chips, password cards, add/edit sheets.
import { filterEntries } from "./vault.js";
import { copyText } from "./clipboard.js";
import { enableDragReorder } from "./drag.js";
import { detectBrand, BRAND_ICONS } from "./brands.js";

const SWIPE_MS = 60; // a finger that has not moved by then is a tap
const FOLD_MS = 280; // same as --fold in styles.css

const ICONS = {
  chevron: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
  lock: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/></svg>',
  plus: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  copy: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  eye: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-2.2 3.1M6.6 6.6C3.7 8.5 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M3 3l18 18M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  expand: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>',
  inbox: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></svg>',
};

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

export function icon(name) {
  const t = document.createElement("template");
  t.innerHTML = ICONS[name];
  return t.content.firstChild;
}

function plural(n, one, few, many) {
  const m10 = n % 10, m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function colorizePassword(pw) {
  return [...pw].map((ch) => {
    if (/\d/.test(ch)) return h("span", { class: "d" }, ch);
    if (/\p{L}/u.test(ch)) return ch;
    return h("span", { class: "s" }, ch);
  });
}

export async function mountApp(root, vault, hooks = {}) {
  const state = {
    entries: [],
    categories: [],
    category: "all",
    openId: null, // the unfolded card on a phone
    revealed: new Set(),
  };
  // With room for two cards in a row they are always open; on a phone they fold.
  const wide = window.matchMedia("(min-width: 680px)");
  let foldOpen = null; // folds the card that is open now
  let sheetEl = null;
  let toastTimer = null;

  // ---------- skeleton ----------
  const countEl = h("span", { class: "count" });
  const chipsEl = h("div", { class: "chips", role: "toolbar", "aria-label": "Разделы" });
  const sliderEl = h("span", { class: "chip-slider", "aria-hidden": "true" });
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  new ResizeObserver(() => markSection(false)).observe(chipsEl);
  document.fonts?.ready.then(() => markSection(false));
  // A mouse has no swipe: the wheel turns the bar sideways.
  chipsEl.addEventListener("wheel", (ev) => {
    if (chipsEl.scrollWidth <= chipsEl.clientWidth || Math.abs(ev.deltaY) <= Math.abs(ev.deltaX)) return;
    ev.preventDefault();
    chipsEl.scrollLeft += ev.deltaY;
  }, { passive: false });
  const listHost = h("section", { "aria-label": "Записи" });

  // Only in the mini app on a computer (browser-button.js).
  const openInBrowser = async () => {
    try {
      await hooks.browser.open();
    } catch (err) {
      toast("Не удалось открыть: " + err.message, "error");
    }
  };
  const fullBtn = hooks.browser
    ? h("button", { class: "icon-btn expand", type: "button", "aria-label": hooks.browser.label, title: hooks.browser.label, onclick: openInBrowser }, icon("expand"))
    : null;

  const header = h("header", { class: "top" },
    h("div", { class: "title-row" }, h("h1", { class: "title", lang: "en" }, "Passwords", countEl), fullBtn),
    h("div", { class: "tabs glass" }, chipsEl),
    h("button", { class: "fab", type: "button", "aria-label": "Добавить пароль", onclick: () => openEntrySheet() }, icon("plus")),
  );
  window.addEventListener("scroll", () => header.classList.toggle("scrolled", window.scrollY > 4), { passive: true });

  wide.addEventListener("change", renderList);

  root.replaceChildren(
    header,
    listHost,
  );

  // ---------- helpers ----------
  function toast(text, kind = "ok") {
    document.querySelector(".toast")?.remove();
    clearTimeout(toastTimer);
    const el = h("div", { class: "toast" + (kind === "error" ? " error" : ""), role: "status" }, text);
    document.body.append(el);
    toastTimer = setTimeout(() => el.remove(), 1500);
  }

  async function copy(text, okText) {
    const ok = await copyText(text);
    toast(ok ? okText : "Не удалось скопировать", ok ? "ok" : "error");
    hooks.haptic?.(ok ? "success" : "error");
  }

  const categoryLabel = (id) => state.categories.find((c) => c.id === id)?.label ?? "Приложения";

  async function reload() {
    [state.entries, state.categories] = await Promise.all([vault.listEntries(), vault.listCategories()]);
    if (state.category !== "all" && !state.categories.some((c) => c.id === state.category)) state.category = "all";
    render();
  }

  // ---------- render ----------
  function render() {
    const n = state.entries.length;
    countEl.textContent = n || "";
    countEl.setAttribute("aria-label", `${n} ${plural(n, "запись", "записи", "записей")}`);
    renderChips();
    renderList();
  }

  function renderChips() {
    const chip = (id, label, n = 0) => {
      const el = h("button", { class: "chip", type: "button", "data-id": id }, label, n ? h("b", {}, n) : null);
      onPress(el, () => openSection(id));
      return el;
    };
    const scrolled = chipsEl.scrollLeft;
    const chips = [
      chip("all", "Все"),
      ...state.categories.map((c) => chip(c.id, c.label, state.entries.filter((e) => e.category === c.id).length)),
    ];
    // On a phone the first four fill the bar exactly; the rest are a swipe away.
    chipsEl.replaceChildren(
      sliderEl,
      h("div", { class: "chips-first" }, ...chips.slice(0, 4)),
      ...chips.slice(4),
      h("button", { class: "chip add", type: "button", "aria-label": "Разделы", title: "Разделы", onclick: openCategoriesSheet }, icon("plus")),
    );
    chipsEl.scrollLeft = scrolled;
    markSection(false);
  }

  // A section opens as soon as it is touched, not when it is released. Where the
  // bar itself scrolls, a finger gets a moment to turn out to be a swipe.
  function onPress(el, act) {
    let timer = 0;
    let from = null;
    const cancel = () => {
      clearTimeout(timer);
      from = null;
    };
    const go = () => {
      cancel();
      act();
    };
    el.addEventListener("pointerdown", (ev) => {
      if (ev.button !== 0) return;
      if (ev.pointerType === "mouse" || chipsEl.scrollWidth <= chipsEl.clientWidth + 1) return go();
      from = ev;
      timer = setTimeout(go, SWIPE_MS);
    });
    el.addEventListener("pointermove", (ev) => from && Math.hypot(ev.clientX - from.clientX, ev.clientY - from.clientY) > 6 && cancel());
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("click", go); // a quick tap, the keyboard or a screen reader; harmless the second time
  }

  function openSection(id) {
    if (state.category === id) return;
    const order = ["all", ...state.categories.map((c) => c.id)];
    const side = Math.sign(order.indexOf(id) - order.indexOf(state.category));
    state.category = id;
    state.openId = null;
    state.revealed.clear();
    markSection(true);
    renderList();
    window.scrollTo(0, 0);
    // the whole list comes in at once, from the side of the chosen section
    for (const el of listHost.children) appear(el, `${side * 28}px, 0`);
    hooks.select?.();
  }

  function appear(el, from, delay = 0) {
    if (calm.matches) return;
    el.animate([{ opacity: 0, transform: `translate(${from})` }, { opacity: 1, transform: "none" }], { duration: 320, delay, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" });
  }

  // Marks the chosen section: one highlight for the whole bar glides to it.
  function markSection(glide) {
    let active = null;
    for (const el of chipsEl.querySelectorAll(".chip[data-id]")) {
      const on = el.dataset.id === state.category;
      el.setAttribute("aria-pressed", String(on));
      if (on) active = el;
    }
    if (!active?.offsetWidth) return;
    sliderEl.classList.toggle("go", glide);
    sliderEl.style.width = `${active.offsetWidth}px`;
    sliderEl.style.transform = `translateX(${active.offsetLeft}px)`;
    // On a phone the bar scrolls: bring the chosen section fully into view.
    const left = active.offsetLeft - chipsEl.scrollLeft;
    const over = left + active.offsetWidth - chipsEl.clientWidth;
    let to = null;
    if (left < 2) to = active.closest(".chips-first") ? 0 : chipsEl.scrollLeft + left - 4;
    else if (over > -2) to = chipsEl.scrollLeft + over + 4;
    if (to !== null) chipsEl.scrollTo({ left: to, behavior: glide && !calm.matches ? "smooth" : "auto" });
  }

  // Pull a card with the mouse, or hold and pull it with a finger, to change the order inside its section.
  function sortable(list) {
    enableDragReorder(list, {
      onStart: () => hooks.impact?.(),
      onDrop: async (ids) => {
        ids.forEach((id, pos) => {
          const e = state.entries.find((x) => x.id === id);
          if (e) e.order = pos;
        });
        try {
          await vault.reorder(ids);
        } catch (err) {
          toast("Не удалось сохранить порядок: " + err.message, "error");
          await reload();
        }
      },
    });
    return list;
  }

  const emptyState = (title, text) =>
    h("div", { class: "empty" }, h("div", { class: "ring glass", "aria-hidden": "true" }, icon("inbox")), h("strong", {}, title), text);

  const groupLabel = (label, n) => h("h2", { class: "group-label" }, h("span", {}, `${label} · ${n}`));

  function renderList() {
    foldOpen = null;
    const items = filterEntries(state.entries, { category: state.category });
    const section = state.categories.find((c) => c.id === state.category);
    const heading = section ? [groupLabel(section.label, items.length)] : [];
    if (!items.length) {
      listHost.replaceChildren(...heading, state.entries.length
        ? emptyState("В этом разделе пусто", "Нажмите +, чтобы добавить пароль")
        : emptyState("Здесь пока пусто", "Нажмите +, чтобы добавить первый пароль"));
      return;
    }
    if (state.category === "all") {
      const groups = state.categories
        .map((c) => [c, items.filter((e) => e.category === c.id)])
        .filter(([, list]) => list.length);
      const orphans = items.filter((e) => !state.categories.some((c) => c.id === e.category));
      listHost.replaceChildren(
        ...groups.flatMap(([c, list]) => [groupLabel(c.label, list.length), sortable(h("ul", { class: "list" }, list.map(row)))]),
        ...(orphans.length ? [groupLabel("Без раздела", orphans.length), h("ul", { class: "list" }, orphans.map(row))] : []),
      );
    } else {
      listHost.replaceChildren(...heading, sortable(h("ul", { class: "list" }, items.map(row))));
    }
  }

  // Small framed logo left of the title for known services (see brands.js).
  function brandIcon(e) {
    const id = detectBrand(e);
    if (!id) return null;
    const t = document.createElement("template");
    t.innerHTML = BRAND_ICONS[id];
    return h("span", { class: "brand", "aria-hidden": "true" }, t.content.firstChild);
  }

  function row(e) {
    const inner = h("div", { class: "row-body" });
    const fill = () => inner.replaceChildren(fields(e, fill), rowActions(e));
    fill();
    const fold = h("div", { class: "fold" }, inner);
    const el = h("li", { class: "row glass", "data-id": e.id });
    const title = h("h3", { class: "row-title" }, e.title);

    if (wide.matches) {
      el.classList.add("open");
      el.append(h("div", { class: "row-head" }, brandIcon(e), title), fold);
      return el;
    }

    const btn = h("button", { class: "row-toggle", type: "button" }, brandIcon(e), title, h("span", { class: "chevron", "aria-hidden": "true" }, icon("chevron")));
    const setOpen = (open) => {
      state.openId = open ? e.id : null;
      foldOpen = open ? () => setOpen(false) : null;
      el.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", String(open));
      if (open) return;
      // once folded, the password is hidden again and «Удалить запись?» is gone
      state.revealed.delete(e.id);
      setTimeout(() => state.openId !== e.id && fill(), FOLD_MS);
    };
    btn.addEventListener("click", () => {
      const open = state.openId === e.id;
      if (!open) foldOpen?.();
      setOpen(!open);
    });
    if (state.openId === e.id) setOpen(true);
    else btn.setAttribute("aria-expanded", "false");
    el.append(h("div", { class: "row-head" }, btn), fold);
    return el;
  }

  function fields(e, refresh) {
    const revealed = state.revealed.has(e.id);
    return h("div", { class: "field-box" },
      e.login
        ? h("div", { class: "field" },
            h("div", { class: "field-main" }, h("span", { class: "field-label" }, "Почта"), h("span", { class: "field-value" }, e.login)),
            h("button", { class: "icon-btn", type: "button", "aria-label": `Скопировать почту: ${e.title}`, onclick: () => copy(e.login, "Почта скопирована") }, icon("copy")),
          )
        : null,
      h("div", { class: "field" },
        h("div", { class: "field-main" },
          h("span", { class: "field-label" }, "Пароль"),
          revealed
            ? h("span", { class: "pw" }, colorizePassword(e.password))
            : h("span", { class: "pw masked", "aria-label": "Пароль скрыт" }, "••••••••"),
        ),
        h("button", {
          class: "icon-btn",
          type: "button",
          "aria-label": `${revealed ? "Скрыть" : "Показать"} пароль: ${e.title}`,
          "aria-pressed": String(revealed),
          onclick: () => {
            revealed ? state.revealed.delete(e.id) : state.revealed.add(e.id);
            refresh();
          },
        }, icon(revealed ? "eyeOff" : "eye")),
        h("button", { class: "icon-btn", type: "button", "aria-label": `Скопировать пароль: ${e.title}`, onclick: () => copy(e.password, "Пароль скопирован") }, icon("copy")),
      ),
      e.note
        ? h("div", { class: "field" }, h("div", { class: "field-main" }, h("span", { class: "field-label" }, "Заметка"), h("span", { class: "field-note" }, e.note)))
        : null,
    );
  }

  // Bottom of a card: «Изменить» on the left, «Удалить» (with confirm) on the right.
  function rowActions(e) {
    const bar = h("div", { class: "row-actions" });
    const normal = () => bar.replaceChildren(
      h("button", { class: "text-btn", type: "button", onclick: () => openEntrySheet(e) }, "Изменить"),
      h("button", { class: "text-btn danger", type: "button", onclick: confirm }, "Удалить"),
    );
    const confirm = () => bar.replaceChildren(
      h("span", { class: "row-confirm" }, "Удалить запись?"),
      h("span", { class: "row-confirm-btns" },
        h("button", { class: "text-btn", type: "button", onclick: normal }, "Отмена"),
        h("button", {
          class: "text-btn danger",
          type: "button",
          onclick: async () => {
            try {
              await vault.deleteEntry(e.id);
              await reload();
              toast("Запись удалена");
            } catch (err) {
              toast("Не удалось удалить: " + err.message, "error");
            }
          },
        }, "Удалить"),
      ),
    );
    normal();
    return bar;
  }

  // ---------- sheets ----------
  function openSheet(...content) {
    closeSheet(false);
    const sheet = h("div", { class: "sheet", role: "dialog", "aria-modal": "true" }, h("div", { class: "grabber" }), ...content);
    sheetEl = h("div", { class: "scrim", onclick: (ev) => ev.target === sheetEl && closeSheet() }, sheet);
    document.body.append(sheetEl);
    document.body.classList.add("sheet-open");
    hooks.onSheetChange?.(true);
    sheet.querySelector("input, select, textarea, button:not(.grabber)")?.focus({ preventScroll: true });
  }

  function closeSheet(notify = true) {
    if (!sheetEl) return;
    sheetEl.remove();
    sheetEl = null;
    document.body.classList.remove("sheet-open");
    if (notify) hooks.onSheetChange?.(false);
  }

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && sheetEl) closeSheet();
  });

  function openEntrySheet(entry = null) {
    const editing = Boolean(entry);
    const defaultCat = state.category !== "all" ? state.category : "mail";
    const title = h("input", { class: "input", name: "title", value: entry?.title ?? "", placeholder: "Например, Gmail рабочий", autocomplete: "off" });
    const login = h("input", { class: "input", name: "login", value: entry?.login ?? "", placeholder: "Например, name@gmail.com", inputmode: "email", autocomplete: "off", autocapitalize: "off", spellcheck: false });
    const password = h("input", { class: "input", name: "password", type: "password", value: entry?.password ?? "", autocomplete: "off", autocapitalize: "off", spellcheck: false });
    const eyeBtn = h("button", {
      class: "icon-btn",
      type: "button",
      "aria-label": "Показать пароль",
      onclick: () => {
        const show = password.type === "password";
        password.type = show ? "text" : "password";
        eyeBtn.setAttribute("aria-label", show ? "Скрыть пароль" : "Показать пароль");
        eyeBtn.replaceChildren(icon(show ? "eyeOff" : "eye"));
      },
    }, icon("eye"));
    const category = h("select", { class: "input", name: "category" },
      state.categories.map((c) => h("option", { value: c.id, selected: (entry?.category ?? defaultCat) === c.id }, c.label)),
    );
    const error = h("p", { class: "form-error", role: "alert" });
    const footer = h("div", { class: "form" });

    const saveBtn = h("button", { class: "btn primary", type: "submit" }, editing ? "Сохранить" : "Добавить");
    const deleteBtn = editing
      ? h("button", { class: "btn ghost", type: "button", onclick: () => footer.replaceChildren(confirmDelete) }, "Удалить запись")
      : null;
    const confirmDelete = editing
      ? h("div", { class: "confirm" },
          h("p", {}, "Удалить эту запись насовсем?"),
          h("button", { class: "btn secondary", type: "button", onclick: () => footer.replaceChildren(saveBtn, deleteBtn) }, "Отмена"),
          h("button", {
            class: "btn primary",
            type: "button",
            style: "background:var(--danger);color:#fff",
            onclick: async () => {
              try {
                await vault.deleteEntry(entry.id);
                closeSheet();
                await reload();
                toast("Запись удалена");
              } catch (err) {
                error.textContent = "Не удалось удалить: " + err.message;
              }
            },
          }, "Удалить"),
        )
      : null;
    footer.append(saveBtn, ...(deleteBtn ? [deleteBtn] : []));

    const form = h("form", {
      class: "form",
      novalidate: true,
      onsubmit: async (ev) => {
        ev.preventDefault();
        error.textContent = "";
        saveBtn.disabled = true;
        try {
          const saved = await vault.saveEntry({
            ...(entry ?? {}),
            title: title.value,
            login: login.value,
            password: password.value,
            category: category.value,
            // a new section gets the entry at its end of the manual order
            order: entry && entry.category === category.value ? entry.order : null,
          });
          state.openId = saved.id;
          closeSheet();
          await reload();
          listHost.querySelector(`[data-id="${CSS.escape(saved.id)}"]`)?.scrollIntoView({ block: "nearest" });
          toast(editing ? "Изменения сохранены" : "Пароль добавлен");
        } catch (err) {
          error.textContent = err.message;
        } finally {
          saveBtn.disabled = false;
        }
      },
    },
      h("label", {}, "Название", title),
      h("label", {}, "Почта", login),
      h("label", {}, "Пароль", h("div", { class: "pw-field" }, password, eyeBtn)),
      h("label", {}, "Раздел", category),
      error,
      footer,
    );
    openSheet(h("h2", {}, editing ? "Изменить запись" : "Новый пароль"), form);
  }

  function openCategoriesSheet() {
    const list = h("ul", { class: "cat-list" });
    const error = h("p", { class: "form-error", role: "alert" });
    const input = h("input", { class: "input", placeholder: "Новый раздел, например «Игры»", autocomplete: "off" });

    function renderCats() {
      list.replaceChildren(
        ...state.categories.map((c) => {
          const custom = c.id.startsWith("c_");
          if (!custom) return h("li", {}, h("span", {}, c.label), h("span", { class: "fixed" }, "основной"));
          const used = state.entries.filter((e) => e.category === c.id).length;
          const del = h("button", {
            class: "text-btn",
            type: "button",
            style: "color:var(--muted)",
            onclick: async () => {
              if (del.dataset.armed !== "1") {
                del.dataset.armed = "1";
                del.textContent = used ? `Удалить? ${used} → «Приложения»` : "Точно удалить?";
                del.style.color = "var(--danger)";
                return;
              }
              try {
                await vault.deleteCategory(c.id);
                await reload();
                renderCats();
                toast(used ? "Раздел удалён, записи в «Приложения»" : "Раздел удалён");
              } catch (err) {
                error.textContent = err.message;
              }
            },
          }, "Удалить");
          return h("li", {}, h("span", {}, c.label), del);
        }),
      );
    }
    renderCats();

    const form = h("form", {
      class: "add-cat",
      onsubmit: async (ev) => {
        ev.preventDefault();
        error.textContent = "";
        try {
          const c = await vault.addCategory(input.value);
          input.value = "";
          await reload();
          renderCats();
          toast(`Раздел «${c.label}» добавлен`);
        } catch (err) {
          error.textContent = err.message;
        }
      },
    }, input, h("button", { class: "btn primary", type: "submit" }, "Добавить"));

    openSheet(h("h2", {}, "Разделы"), list, form, error);
  }

  // ---------- boot ----------
  try {
    await reload();
    // the first cards come up one after another
    [...listHost.querySelectorAll(".group-label, .row, .empty")].forEach((el, i) => appear(el, "0, 10px", Math.min(i, 8) * 20));
  } catch (err) {
    listHost.replaceChildren(
      h("div", { class: "empty" },
        h("strong", {}, "Не удалось загрузить записи"),
        String(err.message || err),
        h("div", {}, h("button", { class: "text-btn", type: "button", onclick: () => location.reload() }, "Попробовать снова")),
      ),
    );
  }

  return { reload, closeSheet, isSheetOpen: () => Boolean(sheetEl) };
}
