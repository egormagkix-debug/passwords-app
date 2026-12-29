// Light that follows the pointer: the rim of the glass panel under it, and a
// soft glow on the striped backdrop when it is between panels (mouse only).
const RADIUS = 240;
// The parts of a card between its inner lines: only the one under the pointer is lit inside.
const ZONES = ".row-head, .field, .row-actions";

export function startLight(doc = document) {
  let lit = null;
  const light = (ev) => {
    const el = ev.target.closest?.(".glass") ?? null;
    if (lit !== el) lit?.classList.remove("lit");
    lit = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${ev.clientX - r.left}px`);
    el.style.setProperty("--my", `${ev.clientY - r.top}px`);
    const zone = ev.target.closest(ZONES); // null right on a line: the last part stays lit
    if (zone && el.contains(zone)) {
      const z = zone.getBoundingClientRect();
      const inner = r.top + el.clientTop;
      // whole pixels, so that not even a part of a line is lit
      el.style.setProperty("--zone-top", `${Math.round(z.top) + zone.clientTop - inner}px`);
      el.style.setProperty("--zone-bottom", `${inner + el.clientHeight - Math.round(z.bottom)}px`);
    }
    el.classList.add("lit");
  };
  const off = () => {
    lit?.classList.remove("lit");
    lit = null;
  };
  doc.addEventListener("pointermove", light, { passive: true });
  doc.addEventListener("pointerdown", light, { passive: true });
  doc.addEventListener("pointercancel", off, { passive: true });
  doc.addEventListener("pointerup", (ev) => {
    if (ev.pointerType !== "mouse") setTimeout(off, 350);
  }, { passive: true });
  doc.documentElement.addEventListener("mouseleave", off);

  const canvas = doc.getElementById("water");
  if (!canvas || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const ctx = canvas.getContext("2d");
  const glow = { x: 0, y: 0, alpha: 0, on: false };
  let raf = 0;

  const kick = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(innerWidth * dpr);
    canvas.height = Math.round(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    kick();
  }
  function frame() {
    raf = 0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    const target = glow.on ? 1 : 0;
    glow.alpha += (target - glow.alpha) * 0.08;
    if (Math.abs(target - glow.alpha) < 0.01) glow.alpha = target;
    if (glow.alpha > 0) {
      const g = ctx.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, RADIUS);
      for (let k = 0; k <= 24; k++) {
        const f = 1 - k / 24;
        g.addColorStop(k / 24, `rgba(255,255,255,${0.42 * f * f * (0.55 + 0.45 * f) * glow.alpha})`);
      }
      ctx.fillStyle = g;
      ctx.fillRect(glow.x - RADIUS, glow.y - RADIUS, RADIUS * 2, RADIUS * 2);
    }
    if (glow.alpha !== target) kick(); // stop drawing once the light has settled
  }
  doc.addEventListener("pointermove", (ev) => {
    if (ev.pointerType !== "mouse") return;
    glow.x = ev.clientX;
    glow.y = ev.clientY;
    glow.on = !ev.target.closest?.(".glass, .fab, .scrim");
    kick();
  }, { passive: true });
  doc.documentElement.addEventListener("mouseleave", () => {
    glow.on = false;
    kick();
  });
  addEventListener("resize", resize);
  resize();
}
