// Long-press then drag to reorder the cards of one list.
// A quick swipe still scrolls the page: the drag only starts after the finger
// has stayed still for HOLD_MS. Works with touch (phone) and mouse (desktop).
const HOLD_MS = 350;
const MOVE_TOLERANCE = 8; // px the finger may wobble during the hold

export function enableDragReorder(list, { item = ".row", handle = ".row-head", onStart, onDrop }) {
  let timer = 0;
  let drag = null; // { el, startX, startY, startLeft, startTop, over, ids }
  let pending = null; // { el, x, y }

  const items = () => [...list.querySelectorAll(`:scope > ${item}`)];

  function begin() {
    const { el, x, y } = pending;
    pending = null;
    drag = { el, startX: x, startY: y, startLeft: el.offsetLeft, startTop: el.offsetTop, over: null, ids: items().map((n) => n.dataset.id).join() };
    list.classList.add("reordering");
    el.classList.add("dragging");
    onStart?.();
  }

  function move(x, y) {
    const { el, startX, startY, startLeft, startTop } = drag;
    const top = startTop + (y - startY);
    if (new Set(items().map((n) => n.offsetLeft)).size > 1) return moveInGrid(startLeft + (x - startX), top);
    const center = top + el.offsetHeight / 2;
    // find the first other card whose middle is below our middle and sit before it
    const before = items().find((n) => n !== el && n.offsetTop + n.offsetHeight / 2 > center);
    if (before !== el.nextElementSibling) list.insertBefore(el, before ?? null);
    el.style.transform = `translateY(${top - el.offsetTop}px)`;
  }

  // Two cards in a row: the carried card takes the place of the card its middle is over.
  function moveInGrid(left, top) {
    const { el } = drag;
    const cx = left + el.offsetWidth / 2;
    const cy = top + el.offsetHeight / 2;
    const over = items().find((n) => n !== el
      && cx >= n.offsetLeft && cx < n.offsetLeft + n.offsetWidth
      && cy >= n.offsetTop && cy < n.offsetTop + n.offsetHeight) ?? null;
    if (over && over !== drag.over) {
      const after = el.compareDocumentPosition(over) & Node.DOCUMENT_POSITION_FOLLOWING;
      list.insertBefore(el, after ? over.nextElementSibling : over);
    }
    drag.over = over;
    el.style.transform = `translate(${left - el.offsetLeft}px, ${top - el.offsetTop}px)`;
  }

  function finish() {
    clearTimeout(timer);
    window.removeEventListener("mousemove", onMouseMove);
    window.removeEventListener("mouseup", finish);
    pending = null;
    if (!drag) return;
    const { el, ids } = drag;
    drag = null;
    el.classList.remove("dragging");
    el.style.transform = "";
    list.classList.remove("reordering");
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

  function press(target, x, y) {
    const el = target.closest(item);
    if (!el || el.parentElement !== list || !target.closest(handle)) return;
    pending = { el, x, y };
    timer = setTimeout(begin, HOLD_MS);
  }

  function shift(x, y, ev) {
    if (drag) {
      ev.preventDefault(); // no page scroll while carrying a card
      move(x, y);
    } else if (pending && Math.hypot(x - pending.x, y - pending.y) > MOVE_TOLERANCE) {
      clearTimeout(timer); // it is a scroll, not a hold
      pending = null;
    }
  }

  // touch (phones): non-passive so the move can stop scrolling once dragging
  list.addEventListener("touchstart", (ev) => {
    if (ev.touches.length === 1) press(ev.target, ev.touches[0].clientX, ev.touches[0].clientY);
  }, { passive: true });
  list.addEventListener("touchmove", (ev) => shift(ev.touches[0].clientX, ev.touches[0].clientY, ev), { passive: false });
  list.addEventListener("touchend", finish);
  list.addEventListener("touchcancel", finish);
  list.addEventListener("contextmenu", (ev) => { if (pending || drag) ev.preventDefault(); });

  // mouse (desktop): window listeners live only while the button is down
  const onMouseMove = (ev) => shift(ev.clientX, ev.clientY, ev);
  list.addEventListener("mousedown", (ev) => {
    if (ev.button !== 0) return;
    press(ev.target, ev.clientX, ev.clientY);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", finish);
  });
}
