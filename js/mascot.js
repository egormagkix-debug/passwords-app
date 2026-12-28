// Lock + key illustration for the lock screen. States are CSS classes on the root:
//   idle   — the key floats next to the lock
//   look / closed / peek — the key leans toward the lock while a password is typed
// plus one-shot reactions: shake() on a wrong password, open() on success
// (the key flies into the keyhole, turns, and the shackle pops open).
const SVG = `
<svg class="mascot" viewBox="-25 0 240 200" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="lk-metal" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#3a3a3a"/>
      <stop offset="0.18" stop-color="#1b1b1b"/>
      <stop offset="0.55" stop-color="#101010"/>
      <stop offset="0.85" stop-color="#242424"/>
      <stop offset="1" stop-color="#4a4a4a"/>
    </linearGradient>
    <linearGradient id="lk-shackle" x1="0" x2="1" y1="0" y2="0">
      <stop offset="0" stop-color="#5c5c5c"/>
      <stop offset="0.3" stop-color="#1a1a1a"/>
      <stop offset="0.6" stop-color="#2c2c2c"/>
      <stop offset="0.8" stop-color="#8a8a8a"/>
      <stop offset="1" stop-color="#2a2a2a"/>
    </linearGradient>
    <linearGradient id="lk-key" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0" stop-color="#5a5a5a"/>
      <stop offset="0.45" stop-color="#1c1c1c"/>
      <stop offset="1" stop-color="#3c3c3c"/>
    </linearGradient>
  </defs>

  <g class="m-shackle">
    <path d="M65 96 V64 a30 30 0 0 1 60 0 V96" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="18"/>
    <path d="M65 96 V64 a30 30 0 0 1 60 0 V96" fill="none" stroke="url(#lk-shackle)" stroke-width="15.5"/>
  </g>

  <g class="m-body">
    <rect x="30" y="90" width="130" height="102" rx="14" fill="url(#lk-metal)" stroke="rgba(255,255,255,0.3)" stroke-width="1.2"/>
    <rect x="31" y="91" width="128" height="10" rx="9" fill="rgba(255,255,255,0.06)"/>
    <g stroke-width="1.4">
      <line x1="31" x2="159" y1="108" y2="108" stroke="#000"/>
      <line x1="31" x2="159" y1="109.6" y2="109.6" stroke="rgba(255,255,255,0.16)"/>
      <line x1="31" x2="159" y1="113" y2="113" stroke="#000"/>
      <line x1="31" x2="159" y1="114.6" y2="114.6" stroke="rgba(255,255,255,0.12)"/>
      <line x1="31" x2="159" y1="170" y2="170" stroke="#000"/>
      <line x1="31" x2="159" y1="171.6" y2="171.6" stroke="rgba(255,255,255,0.12)"/>
      <line x1="31" x2="159" y1="175" y2="175" stroke="#000"/>
      <line x1="31" x2="159" y1="176.6" y2="176.6" stroke="rgba(255,255,255,0.16)"/>
    </g>
    <path class="m-hole" d="M95 128 a8.5 8.5 0 0 1 4.6 15.6 L101 158 h-12 l1.4 -14.4 A8.5 8.5 0 0 1 95 128 Z"
      fill="#000" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
  </g>

  <g class="k-float">
    <g class="k">
      <g class="k-blade">
        <path d="M-5.5 -8 H5.5 V30 L0 40 L-5.5 34 Z" fill="url(#lk-key)" stroke="rgba(255,255,255,0.3)" stroke-width="1"/>
        <path d="M5 8 h4 v4 h-4 M5 16 h5 v4 h-5 M5 24 h3.5 v4 h-3.5" fill="#262626" stroke="rgba(255,255,255,0.3)" stroke-width="0.8"/>
        <line x1="-1" x2="-1" y1="2" y2="32" stroke="rgba(0,0,0,0.6)" stroke-width="1.4"/>
      </g>
      <path class="k-bow" fill-rule="evenodd" fill="url(#lk-key)" stroke="rgba(255,255,255,0.35)" stroke-width="1.1"
        d="M0 -40 a17 17 0 1 1 0 34 a17 17 0 1 1 0 -34 Z M3 -33 a5.5 5.5 0 1 0 0 11 a5.5 5.5 0 1 0 0 -11 Z"/>
    </g>
  </g>
</svg>`;

const MOODS = ["idle", "look", "closed", "peek"];

export function createMascot(doc = document) {
  const wrap = doc.createElement("div");
  wrap.className = "mascot-wrap is-idle";
  wrap.innerHTML = SVG.trim();

  const restart = (cls) => {
    wrap.classList.remove(cls);
    void wrap.offsetWidth; // let the animation run again
    wrap.classList.add(cls);
  };

  return {
    el: wrap,
    setMood(mood) {
      if (!MOODS.includes(mood) || wrap.classList.contains("is-open")) return;
      for (const m of MOODS) wrap.classList.toggle(`is-${m}`, m === mood);
    },
    shake() {
      restart("is-shake");
    },
    open() {
      for (const m of MOODS) wrap.classList.remove(`is-${m}`);
      wrap.classList.add("is-open");
    },
  };
}
