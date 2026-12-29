// Drag the cards of one list to reorder them.
// Mouse: take a card anywhere (except its buttons) and pull. Finger: hold the
// card for a moment first, because a plain swipe scrolls the page.
const HOLD_MS = 280;
const TOUCH_TOLERANCE = 8; // px the finger may wobble during the hold
const MOUSE_START = 5; // px the mouse has to travel, so that a click stays a click
const EDGE = 90; // near the top or bottom of the screen the page scrolls along
const MOVE = { duration: 480, easing: "cubic-bezier(0.4, 0, 0.2, 1)" }; // unhurried, soft at both ends

export function enableDragReorder(list, { item = ".row", allow = ".row-toggle", onStart, onDrop }) {
  let timer = 0;
  let raf = 0;
  let pending = null; // { el, x, y, mouse }
  let drag = null; // { el, x, y, startX, startY, startLeft, startTop, maxScroll, over, ids }

  const items = () => [...list.querySelectorAll(`:scope > ${item}`)];
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function press(target, x, y, mouse) {
    const el = target.closest(item);
    if (!el || el.parentElement !== list || items().length < 2) return;
    const button = target.closest("button, a, input");
    if (button && !button.matches(allow)) return;
    pending = { el, x, y, mouse };
    if (mouse) document.documentElement.classList.add("carrying");
    else timer = setTimeout(begin, HOLD_MS);
  }

  function shift(x, y, ev) {
    if (pending) {
      const moved = Math.hypot(x - pending.x, y - pending.y);
      if (pending.mouse) {
        if (moved < MOUSE_START) return;
        begin();
      } else if (moved > TOUCH_TOLERANCE) {
        clearTimeout(timer); // it is a scroll, not a hold
        pending = null;
      }
    }
    if (!drag) return;
    ev.preventDefault(); // no page scroll or text selection while carrying a card
    drag.x = x;
    drag.y = y;
    place();
  }

  function begin() {
    const { el, x, y } = pending;
    pending = null;
    drag = {
      el, x, y, startX: x, startY: y + scrollY, startLeft: el.offsetLeft, startTop: el.offsetTop,
      maxScroll: document.documentElement.scrollHeight - innerHeight, // the carried card must not stretch the page
      over: null, ids: items().map((n) => n.dataset.id).join(),
    };
    document.documentElement.classList.add("carrying");
    el.classList.add("dragging");
    raf = requestAnimationFrame(edgeScroll);
    onStart?.();
  }

  // Puts the card under the pointer and, when it has moved far enough, into its new place.
  function place() {
    const { el, x, y, startX, startY, startLeft, startTop } = drag;
    const left = startLeft + (x - startX);
    const top = startTop + (y + scrollY - startY);
    const others = items().filter((n) => n !== el);
    const twoInRow = new Set(items().map((n) => n.offsetLeft)).size > 1;
    if (twoInRow) placeInGrid(others, left + el.offsetWidth / 2, top + el.offsetHeight / 2);
    else {
      // one column: sit before the first card whose middle is below ours
      const middle = top + el.offsetHeight / 2;
      const before = others.find((n) => n.offsetTop + n.offsetHeight / 2 > middle) ?? null;
      if (before !== el.nextElementSibling) insert(before);
    }
    el.style.transform = `translate(${twoInRow ? left - el.offsetLeft : 0}px, ${top - el.offsetTop}px)`;
  }

  // Two cards in a row: take the place of the card our middle is over. Pulled out
  // of the section, the card goes to the nearest place in it.
  function placeInGrid(others, x, y) {
    const all = items();
    const end = all[all.length - 1];
    const cx = Math.max(all[0].offsetLeft, Math.min(x, list.offsetLeft + list.offsetWidth - 1));
    const cy = Math.max(all[0].offsetTop, Math.min(y, end.offsetTop + end.offsetHeight - 1));
    const over = others.find((n) => cx >= n.offsetLeft && cx < n.offsetLeft + n.offsetWidth
      && cy >= n.offsetTop && cy < n.offsetTop + n.offsetHeight) ?? null;
    if (over && over !== drag.over) {
      const after = drag.el.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING;
      insert(after ? over.nextElementSibling : over);
    } else if (!over && end !== drag.el && cy >= end.offsetTop && cx >= end.offsetLeft + end.offsetWidth) {
      insert(null); // the free place after the last card
    }
    drag.over = over;
  }

  // Moves the carried card in the list; the others glide to their new places.
  function insert(before) {
    const others = items().filter((n) => n !== drag.el);
    const from = others.map((n) => n.getBoundingClientRect());
    for (const n of others) n.getAnimations().forEach((a) => a.id === "glide" && a.cancel());
    list.insertBefore(drag.el, before);
    if (calm()) return;
    others.forEach((n, i) => {
      const to = n.getBoundingClientRect();
      const dx = from[i].left - to.left;
      const dy = from[i].top - to.top;
      if (dx || dy) n.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { ...MOVE, id: "glide" });
    });
  }

  function edgeScroll() {
    if (!drag) return;
    const up = EDGE - drag.y;
    const down = drag.y - (innerHeight - EDGE);
    const step = up > 0 ? -up : down > 0 ? down : 0;
    if (step) {
      const was = scrollY;
      scrollTo(0, Math.max(0, Math.min(drag.maxScroll, was + Math.max(-14, Math.min(14, step / 5)))));
      if (scrollY !== was) place();
    }
    raf = requestAnimationFrame(edgeScroll);
  }

  function finish() {
    clearTimeout(timer);
    cancelAnimationFrame(raf);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", finish);
    pending = null;
    document.documentElement.classList.remove("carrying");
    if (!drag) return;
    const { el, ids } = drag;
    drag = null;
    const from = el.style.transform;
    el.style.transform = "";
    el.classList.remove("dragging");
    // settles into its place above the other cards
    if (from && !calm()) el.animate([{ transform: from, zIndex: 4 }, { transform: "none", zIndex: 4 }], { ...MOVE, duration: 320, id: "glide" });
    // the click that follows the release must not press anything on the card
    window.addEventListener("click", stop, true);
    setTimeout(() => window.removeEventListener("click", stop, true), 60);
    const now = items().map((n) => n.dataset.id);
    if (now.join() !== ids) onDrop?.(now);
  }
  const stop = (ev) => {
    ev.stopPropagation();
    ev.preventDefault();
  };

  // touch: non-passive so the move can stop scrolling once dragging
  list.addEventListener("touchstart", (ev) => {
    if (ev.touches.length === 1) press(ev.target, ev.touches[0].clientX, ev.touches[0].clientY, false);
    else finish();
  }, { passive: true });
  list.addEventListener("touchmove", (ev) => shift(ev.touches[0].clientX, ev.touches[0].clientY, ev), { passive: false });
  list.addEventListener("touchend", finish);
  list.addEventListener("touchcancel", finish);
  list.addEventListener("contextmenu", (ev) => { if (drag || (pending && !pending.mouse)) ev.preventDefault(); });
  list.addEventListener("dragstart", (ev) => ev.preventDefault());

  // mouse: window listeners live only while the button is down
  const onMouseMove = (ev) => shift(ev.clientX, ev.clientY, ev);
  list.addEventListener("mousedown", (ev) => {
    if (ev.button !== 0) return;
    press(ev.target, ev.clientX, ev.clientY, true);
    if (!pending) return;
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", finish);
  });
}
