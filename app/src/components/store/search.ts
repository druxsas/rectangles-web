import { COLLECTION_LABEL, PRODUCTS, type Collection, type Product } from "@/stores/checkout";

/**
 * The store's search. It is a guided one: whatever is typed is matched
 * against what the shop has, and the answer is always something that exists —
 * a product, or a kind of product. There is no page of results for a word
 * nobody sells: a typo or an unknown word gets the closest there is.
 */

/** A group of products people look for by name; `collection` when it is one of the store's own. */
export type Kind = { id: string; label: string; words: string; products: string[]; collection?: Collection };
export const KINDS: Kind[] = [
  { id: "vinyl", label: "Vinyl records", words: "lp album music", products: ["sessions-01", "sessions-02"] },
  { id: "boards", label: "Skateboards", words: "decks completes boards sk8", products: ["complete-01", "black-frame-deck"] },
  { id: "parts", label: "Skate parts", words: "trucks wheels grip tape spares sk8", products: ["ivory-wheels", "raw-trucks", "classic-grip"] },
  { id: "turntable", label: "Turntable gear", words: "record player accessories needle slipmat crate", products: ["framed-slipmat", "needle-stylus", "record-crate"] },
  { id: "apparel", label: COLLECTION_LABEL.apparel, collection: "apparel", words: "clothing clothes tees t-shirt tshirt hoodies sweatshirt", products: ["desktop", "arcade", "vinyl", "street"].flatMap((c) => [`${c}-tee`, `${c}-hoodie`]) },
  { id: "night-shift", label: "Everything Night Shift", words: "game series", products: ["night-shift-cart", "night-shift-poster", "night-shift-ost"] },
  { id: "gaming", label: "Gaming gear", words: "controller gamepad case accessories", products: ["ivory-pad", "cartridge-case"] },
  { id: "desk", label: "Desk setup", words: "keyboard mouse computer office", products: ["technical-mousepad", "beige-keycaps"] },
  { id: "wall", label: "Posters & stickers", words: "print decoration art", products: ["night-shift-poster", "old-hardware-stickers"] },
];

/** The menu's own, but for the one already among the kinds. */
const COLLECTIONS = (Object.keys(COLLECTION_LABEL) as Collection[]).filter((c) => !KINDS.some((k) => k.collection === c)).map((c): Kind => ({ id: c, label: COLLECTION_LABEL[c], words: c === "retro" ? "retro vintage computers hardware" : "", collection: c, products: PRODUCTS.filter((p) => p.collection === c).map((p) => p.id) }));

/** Other words for a product, besides those in its name, collection and colours. */
const ALSO: Record<string, string> = {
  "complete-01": "skateboard complete board setup custom deck trucks wheels",
  "sessions-01": "vinyl record lp album music",
  "sessions-02": "vinyl record lp album music night",
  "night-shift-cart": "game cartridge videogame video",
  "desktop-tee": "t-shirt tshirt shirt clothing cotton",
  "black-frame-deck": "skateboard board maple graphic black frame",
  "ivory-wheels": "white urethane skateboard 53mm",
  "framed-slipmat": "turntable felt slip mat",
  "ivory-pad": "gamepad joystick joypad usb",
  "night-shift-poster": "print wall art",
  "desktop-hoodie": "sweatshirt sweater hooded fleece clothing",
  "old-hardware-stickers": "decals laptop",
  "raw-trucks": "skateboard aluminium axle raw silver",
  "classic-grip": "griptape skateboard sandpaper",
  "needle-stylus": "needle turntable cartridge record player",
  "record-crate": "box storage vinyl lp steel metal",
  "night-shift-ost": "original soundtrack cassette tape music",
  "cartridge-case": "box storage games",
  "technical-mousepad": "mouse pad mat desk",
  "beige-keycaps": "keyboard keys caps mechanical retro",
};

export type Suggestion =
  | { type: "product"; id: string; label: string; product: Product }
  | { type: "kind"; id: string; label: string; kind: Kind };

export type Answer = {
  /** What there is for it, best first. */
  found: Suggestion[];
  /** `exact`: it is in the shop. `near`: not as typed, and these are the closest. `none`: nothing like it; these are the kinds there are. */
  how: "exact" | "near" | "none";
  /** The rest of the first suggestion, to be offered in grey after what is typed. */
  completion: string;
};

/** Lower case, no accents, anything but letters and digits as a space. Same length as the original, so places in one are places in the other. */
export function plain(s: string) {
  return [...s].map((c) => (c.normalize("NFD")[0] ?? " ").toLowerCase().replace(/[^a-z0-9]/, " ")).join("");
}
const split = (s: string) => plain(s).split(" ").filter(Boolean);

type Entry = { suggestion: Suggestion; label: string[]; words: string[] };
const ENTRIES: Entry[] = [
  ...[...KINDS, ...COLLECTIONS].map((kind): Entry => ({ suggestion: { type: "kind", id: kind.id, label: kind.label, kind }, label: split(kind.label), words: split(kind.words) })),
  ...PRODUCTS.map((p): Entry => ({
    suggestion: { type: "product", id: p.id, label: p.shortTitle, product: p },
    label: split(p.shortTitle),
    words: split([p.title, COLLECTION_LABEL[p.collection], ALSO[p.id] ?? ALSO[p.id.replace(/^(arcade|vinyl|street)/, "desktop")] ?? "", ...(p.colors ?? []).map((c) => c.label)].join(" ")),
  })),
];

/** At most one slip apart: a letter wrong, missing, extra, or two swapped. */
function oneSlip(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const rest = (x: string, n: number) => x.slice(i + n);
  return rest(a, 1) === rest(b, 1) || rest(a, 1) === rest(b, 0) || rest(a, 0) === rest(b, 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && rest(a, 2) === rest(b, 2));
}
/** `typed` starts `word`, give or take a slip. */
const nearly = (typed: string, word: string) => typed.length >= 4 && [-1, 0, 1].some((d) => oneSlip(typed, word.slice(0, typed.length + d)));

/** Every word typed has to be the start of one of the entry's. Lower is better; null when it is not it. */
function score(e: Entry, typed: string[], fits: (typed: string, word: string) => boolean) {
  let total = 0;
  for (const [i, t] of typed.entries()) {
    const at = e.label.findIndex((w) => fits(t, w));
    if (at === i) total += 0;
    else if (at >= 0) total += 1;
    else if (e.words.some((w) => fits(t, w))) total += 3;
    else return null;
  }
  // The whole name typed: that is the one.
  return e.label.join(" ") === typed.join(" ") ? -1 : total;
}

function look(typed: string[], fits: (typed: string, word: string) => boolean) {
  return ENTRIES.map((e, order) => ({ e, order, score: score(e, typed, fits) }))
    .filter((r): r is typeof r & { score: number } => r.score !== null)
    .sort((a, b) => a.score - b.score || a.order - b.order)
    .map((r) => r.e.suggestion);
}

/** Where in `label` what is typed can be read, from the start of a word; -1 if nowhere. */
export function placeIn(label: string, typed: string) {
  const [l, t] = [plain(label), plain(typed).trimStart()];
  if (!t.trim()) return -1;
  for (let i = l.indexOf(t); i >= 0; i = l.indexOf(t, i + 1)) if (i === 0 || l[i - 1] === " ") return i;
  return -1;
}

const BROWSE = KINDS.map((kind): Suggestion => ({ type: "kind", id: kind.id, label: kind.label, kind }));
const starts = (t: string, w: string) => w.startsWith(t);
const startsOrNearly = (t: string, w: string) => starts(t, w) || nearly(t, w);

export function search(typed: string, most = 7): Answer {
  const words = split(typed);
  if (!words.length) return { found: BROWSE, how: "exact", completion: "" };
  const exact = look(words, starts);
  if (exact.length) {
    const label = exact[0].label;
    const at = placeIn(label, typed);
    return { found: exact.slice(0, most), how: "exact", completion: at < 0 ? "" : label.slice(at + typed.trimStart().length) };
  }
  const slips = look(words, startsOrNearly);
  if (slips.length) return { found: slips.slice(0, most), how: "near", completion: "" };
  // Some of the words mean something here ("arcade hoodie"): go by those.
  const known = words.filter((w) => w.length > 2).flatMap((w) => look([w], startsOrNearly).slice(0, 4));
  const found = known.filter((f, i) => known.findIndex((k) => k.type === f.type && k.id === f.id) === i);
  if (found.length) return { found: found.slice(0, most), how: "near", completion: "" };
  return { found: BROWSE, how: "none", completion: "" };
}
