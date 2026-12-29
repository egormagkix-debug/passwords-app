// Service logos shown left of an entry's title. The service is recognised from
// the entry's title first, then from its login (so "TikTok" with a gmail login
// gets the TikTok logo). To add a service: add a rule and an icon below.

const RULES = [
  ["instagram", /instagram|инстаграм|инста|insta/],
  ["tiktok", /tik\s*-?tok|тик\s*-?ток/],
  ["roblox", /roblox|роблокс/],
  ["threads", /threads|тредс|тредз/],
  ["telegram", /telegram|телеграм|телега/],
  // whole word only, so names like «Максим» do not get the Max logo
  ["max", /(^|[^a-zа-яё])(max|макс)([^a-zа-яё]|$)/],
  ["gmail", /gmail|джимейл|гмейл/],
];

// «Play To Go» gets written in many ways («Play 2 Go», «Плэй ту гоу», «play_to_go»,
// Russian letters inside the English name), so it is compared by sound, letters only.
const SOUNDS = { а: "a", е: "e", э: "e", и: "y", й: "y", л: "l", о: "o", п: "p", р: "p", с: "s", т: "t", у: "u", г: "g", i: "y" };
const PLAY_TO_GO = /pl[ae]y?(to|tu|too|two|2)go/;
const soundsLikePlayToGo = (t) =>
  PLAY_TO_GO.test([...t.normalize("NFC")].map((c) => SOUNDS[c] ?? c).join("").replace(/[^\p{L}\p{N}]/gu, ""));

export function detectBrand(entry) {
  for (const text of [entry.title, entry.login]) {
    const t = String(text ?? "").toLowerCase();
    if (!t) continue;
    if (soundsLikePlayToGo(t)) return "playtogo";
    for (const [id, re] of RULES) if (re.test(t)) return id;
  }
  return null;
}

export const BRAND_ICONS = {
  gmail: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M2.5 7.2a2.2 2.2 0 0 1 3.6-1.7l.6.5v13H3.3a.8.8 0 0 1-.8-.8Z"/><path d="M21.5 7.2a2.2 2.2 0 0 0-3.6-1.7l-.6.5v13h3.4a.8.8 0 0 0 .8-.8Z"/><path d="M7.5 6.6 12 10l4.5-3.4v4.7L12 14.7l-4.5-3.4Z"/></svg>',
  instagram: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="18" height="18" rx="5.5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="1.4" fill="currentColor" stroke="none"/></svg>',
  tiktok: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12.53.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07Z"/></svg>',
  roblox: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path fill-rule="evenodd" transform="rotate(15 12 12)" d="M4 4h16v16H4Zm5.3 5.3v5.4h5.4V9.3Z"/></svg>',
  telegram: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width=".6" stroke-linejoin="round"><path d="M21 4.5 2.7 11.4l5.1 2.1 9.6-5.7-6.3 7 7.5 5.2Z"/></svg>',
  // cloud with two people; the triangle in the left head is a hole, so the card shows through
  playtogo: '<svg class="wide" width="20" height="20" viewBox="12.5 3 68 68" fill="currentColor"><path fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round" d="M24.5 54.5A9.65 9.65 0 0 1 24.5 35.2H25.1A14 14 0 0 1 50.5 25L53 26.8A9.6 9.6 0 0 1 67.4 35.2H68A9.65 9.65 0 0 1 68 54.5Z"/><path fill-rule="evenodd" d="M46.5 21a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm-2.7 3.2 6.4 3.3-6.4 3.3Z"/><circle cx="59.7" cy="32.8" r="6"/><path d="M46 55C46 46 52 40 59.7 40S73 46 73 53l-3 2.5Z"/><path d="M33 49.5C33 42 39 36 46 36h4.5q4 .5 2 2.6C47.5 41 44.8 45.500 44 51h-9.500Q33 51 33 49.500Z"/></svg>',
  max: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><circle cx="12.8" cy="11.3" r="6.4" fill="none" stroke="currentColor" stroke-width="3.6"/><path d="M6.6 14.2 4 20.8l6.3-2.4Z"/></svg>',
  threads: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M20.1 8.5C18.8 4.6 15.8 2.7 12 2.7 6.9 2.7 3.9 6.5 3.9 12c0 5.7 3.3 9.5 8.1 9.5 4.1 0 7-2.3 7-5.5 0-2.8-2.4-4.6-5.5-4.7-2.9-.1-4.7.9-4.7 2.6 0 1.4 1.3 2.4 3.1 2.4 2.5 0 3.7-2 3.7-4.5S14.3 7.7 12.2 7.7c-1.3 0-2.2.6-2.8 1.5"/></svg>',
};
