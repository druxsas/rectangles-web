import { create } from "zustand";
import { persist } from "zustand/middleware";
import { DECK_MODELS, SWATCH, TRUCK_FINISHES, WHEEL_COLORS, type Finish, type SavedSetup } from "@/stores/deckViewer";

/**
 * Rectangle's demo store — catalog + cart + in-iMac navigation.
 *
 * The store UI lives ON the counter iMac's display (scenes/store/ImacStore),
 * not in a modal: `isOpen` means the camera has zoomed onto the screen and
 * the page is interactive. Content follows the approved store mockups in
 * /Storyboard/store-mockups (home, product page, Build your setup).
 */

export type ShopScreen = "home" | "product" | "setup" | "cart" | "checkout" | "confirmed";

export type Collection = "games" | "skate" | "music" | "apparel" | "retro";

/** The store's menu, in the order of the 3D shop's zones. The ids stay as they are: receipts kept in people's browsers name them. */
export const COLLECTION_LABEL: Record<Collection, string> = {
  games: "Games",
  skate: "Skate",
  music: "Music",
  apparel: "Apparel",
  retro: "Computing",
};

export type Product = {
  id: string;
  collection: Collection;
  index: string;
  title: string;
  /** Short name used on cards (mockup: "Sessions — Vol. 01"). */
  shortTitle: string;
  price: number;
  tagline: string;
  details: string[];
  /** Product photo. Omitted while the shoot is pending — the UI draws a branded placeholder. */
  image?: string;
  gallery?: string[];
  colors?: { id: string; label: string; swatch: string }[];
  sizes?: string[];
  /** Gallery index to show when a colour is picked (colour id → index). */
  colorShots?: Record<string, number>;
  /** Opens the "Build your setup" configurator instead of a product page. */
  configurable?: boolean;
  /** Kept for the 3D iMac screen art. */
  accent: string;
};

/** The finishes of the custom setups, sold by themselves too: one photo each, in the same order (scripts/optimize-shop.mjs). */
const finishes = (id: string, list: Finish[]) => ({
  image: `/shop/p/${id}-card.webp`,
  gallery: list.map((_, i) => `/shop/p/${id}-main${i ? `-${i + 1}` : ""}.webp`),
  colors: list.map((f) => ({ id: f.id, label: f.label, swatch: SWATCH[f.id] ?? f.color })),
  colorShots: Object.fromEntries(list.map((f, i) => [f.id, i])),
});

/** Front and back, off-white then black. */
const garmentPhotos = (id: string) => ({
  image: `/shop/p/${id}-card.webp`,
  gallery: ["", "-2", "-3", "-4"].map((n) => `/shop/p/${id}-main${n}.webp`),
  colorShots: { "off-white": 0, black: 2 },
});

export const PRODUCTS: Product[] = [
  {
    id: "complete-01",
    collection: "skate",
    index: "01",
    title: "Rectangle's Complete",
    shortTitle: "Rectangle's Complete",
    price: 120,
    tagline: "Deck, grip, trucks, wheels, bearings and hardware. Ready to ride out of the shop.",
    details: ['8.25" 7-ply maple deck', "Raw silver trucks", "Ivory 53 mm wheels", "Set of 8 bearings"],
    image: "/shop/p/complete-card.webp",
    configurable: true,
    accent: "#241a13",
  },
  {
    id: "sessions-01",
    collection: "music",
    index: "02",
    title: "Rectangle's Sessions — Vol. 01",
    shortTitle: "Sessions — Vol. 01",
    price: 25,
    tagline: '12" vinyl. 180 g. Limited pressing. Music for a brighter tomorrow.',
    details: ['12" / 180 g', "Limited pressing of 500", "Includes digital download", "Sleeve by Rectangle's studio"],
    image: "/shop/p/sessions-01-card.webp",
    gallery: ["/shop/p/sessions-01-main.webp"],
    accent: "#0b0b0b",
  },
  {
    id: "night-shift-cart",
    collection: "games",
    index: "03",
    title: "Night Shift — Physical Edition",
    shortTitle: "Night Shift",
    price: 45,
    tagline: "A game about persistence. Cartridge, box and manual.",
    details: ["Cartridge + box + manual", "Full-colour booklet", "Fold-out poster", "Numbered edition"],
    image: "/shop/p/night-shift-cart-card.webp",
    gallery: ["/shop/p/night-shift-cart-main.webp"],
    accent: "#1d1d1f",
  },
  {
    id: "desktop-tee",
    collection: "apparel",
    index: "04",
    title: "Desktop Culture Tee",
    shortTitle: "Desktop Culture Tee",
    price: 35,
    tagline: "Old hardware. New connections. A soft cotton tee for people who grew up clicking.",
    details: ["100% ring-spun cotton, 220 gsm", "Relaxed fit, true to size", "Front block logo, back technical drawing"],
    ...garmentPhotos("desktop-tee"),
    colors: [
      { id: "off-white", label: "Off-white", swatch: "#ece8df" },
      { id: "black", label: "Black", swatch: "#111214" },
    ],
    sizes: ["S", "M", "L", "XL"],
    accent: "#2a4fa0",
  },
  {
    id: "black-frame-deck",
    collection: "skate",
    index: "05",
    title: "Rectangle's Deck",
    shortTitle: "Rectangle's Deck",
    price: 55,
    tagline: "7-ply maple in every graphic of the shop. Deck only: bring your own trucks.",
    details: ["8.25\" × 32\"", "7-ply Canadian maple", "Medium concave", "Grip tape sold separately"],
    ...finishes("black-frame-deck", DECK_MODELS),
    accent: "#16181b",
  },
  {
    id: "ivory-wheels",
    collection: "skate",
    index: "06",
    title: "Rectangle's Wheels — 53 mm",
    shortTitle: "Rectangle's Wheels",
    price: 28,
    tagline: "Set of four. Hard enough for the street, quiet enough for the shop floor.",
    details: ["53 mm / 99A", "Set of 4", "Cast urethane, ivory or in colour", "Printed frame mark"],
    ...finishes("ivory-wheels", WHEEL_COLORS),
    accent: "#2a2622",
  },
  {
    id: "sessions-02",
    collection: "music",
    index: "07",
    title: "Rectangle's Sessions — Vol. 02",
    shortTitle: "Sessions — Vol. 02",
    price: 25,
    tagline: "12\" vinyl. 180 g. The late-night side of the shop playlist.",
    details: ["12\" / 180 g", "Limited pressing of 500", "Includes digital download", "Sleeve by Rectangle's studio"],
    image: "/shop/p/sessions-02-card.webp",
    gallery: ["/shop/p/sessions-02-main.webp"],
    accent: "#101216",
  },
  {
    id: "framed-slipmat",
    collection: "music",
    index: "08",
    title: "Framed Mark Slipmat",
    shortTitle: "Framed Mark Slipmat",
    price: 18,
    tagline: "The felt mat between your turntable's platter and the record. One per platter.",
    details: ["12\" felt, 2 mm", "Screen-printed", "Sold individually"],
    image: "/shop/p/framed-slipmat-card.webp",
    gallery: ["/shop/p/framed-slipmat-main.webp"],
    accent: "#1a1a1c",
  },
  {
    id: "ivory-pad",
    collection: "games",
    index: "09",
    title: "Ivory Controller Pad",
    shortTitle: "Ivory Controller Pad",
    price: 38,
    tagline: "A two-button pad that feels like the one you grew up with. Works over USB-C.",
    details: ["USB-C, 1.8 m cable", "D-pad + 2 face buttons + 2 shoulder", "Works with PC, Mac and handhelds"],
    image: "/shop/p/ivory-pad-card.webp",
    gallery: ["/shop/p/ivory-pad-main.webp"],
    accent: "#23252a",
  },
  {
    id: "night-shift-poster",
    collection: "games",
    index: "10",
    title: "Night Shift — Box Art Poster",
    shortTitle: "Night Shift Poster",
    price: 20,
    tagline: "The Night Shift box art, big enough to read the small print.",
    details: ["50 × 70 cm", "170 gsm uncoated paper", "Shipped rolled"],
    image: "/shop/p/night-shift-poster-card.webp",
    gallery: ["/shop/p/night-shift-poster-main.webp"],
    accent: "#14171c",
  },
  {
    id: "desktop-hoodie",
    collection: "apparel",
    index: "11",
    title: "Desktop Culture Hoodie",
    shortTitle: "Desktop Culture Hoodie",
    price: 70,
    tagline: "Heavyweight fleece with the technical drawing across the back.",
    details: ["400 gsm brushed cotton fleece", "Relaxed fit, true to size", "Chest block logo, back technical drawing"],
    colors: [
      { id: "black", label: "Black", swatch: "#111214" },
      { id: "off-white", label: "Off-white", swatch: "#ece8df" },
    ],
    sizes: ["S", "M", "L", "XL"],
    image: "/shop/p/desktop-hoodie-card.webp",
    gallery: ["/shop/p/desktop-hoodie-main.webp", "/shop/p/desktop-hoodie-main-2.webp"],
    colorShots: { black: 0, "off-white": 1 },
    accent: "#1c2740",
  },
  {
    id: "old-hardware-stickers",
    collection: "retro",
    index: "12",
    title: "Old Hardware Sticker Pack",
    shortTitle: "Old Hardware Stickers",
    price: 8,
    tagline: "Six die-cut stickers for laptops, decks and beige boxes.",
    details: ["6 die-cut vinyl stickers", "Weatherproof", "Matte finish"],
    image: "/shop/p/old-hardware-stickers-card.webp",
    gallery: ["/shop/p/old-hardware-stickers-main.webp"],
    accent: "#20262e",
  },
  {
    id: "raw-trucks",
    collection: "skate",
    index: "13",
    title: "Rectangle's Trucks",
    shortTitle: "Rectangle's Trucks",
    price: 42,
    tagline: "A pair of cast aluminium trucks. All raw, or with the baseplate in colour.",
    details: ["5.25\" hanger, 8.25\" axle", "Sold as a pair", "Raw cast aluminium hanger", "Bushings and pivot cups installed"],
    ...finishes("raw-trucks", TRUCK_FINISHES),
    accent: "#24272b",
  },
  {
    id: "classic-grip",
    collection: "skate",
    index: "14",
    title: "Classic Black Grip Tape",
    shortTitle: "Classic Grip Tape",
    price: 8,
    tagline: "One sheet of coarse black grip with a die-cut frame.",
    details: ["9\" × 33\" sheet", "Die-cut framed mark", "Bubble-free perforation"],
    image: "/shop/p/classic-grip-card.webp",
    gallery: ["/shop/p/classic-grip-main.webp"],
    accent: "#121314",
  },
  {
    id: "needle-stylus",
    collection: "music",
    index: "15",
    title: "Replacement Stylus",
    shortTitle: "Replacement Stylus",
    price: 32,
    tagline: "Fresh needle, fewer excuses. Fits the turntables we sell in the shop.",
    details: ["Elliptical diamond tip", "Tracking force 1.5–2.5 g", "Fits standard half-inch mounts"],
    image: "/shop/p/needle-stylus-card.webp",
    gallery: ["/shop/p/needle-stylus-main.webp"],
    accent: "#1b1d22",
  },
  {
    id: "record-crate",
    collection: "music",
    index: "16",
    title: "Rectangle's Record Crate",
    shortTitle: "Record Crate",
    price: 48,
    tagline: "Perforated steel crate for about eighty records, like the one by the turntable.",
    details: ["Holds ~80 LPs", "Perforated, brushed steel", "Riveted plate with the framed mark", "Handle slots and rubber feet"],
    image: "/shop/p/record-crate-card.webp",
    gallery: ["/shop/p/record-crate-main.webp"],
    accent: "#2b2218",
  },
  {
    id: "night-shift-ost",
    collection: "music",
    index: "17",
    title: "Night Shift — Original Soundtrack",
    shortTitle: "Night Shift OST",
    price: 22,
    tagline: "The full Night Shift score on cassette, with a download code.",
    details: ["Cassette, 42 minutes", "Includes digital download", "Printed J-card with liner notes"],
    image: "/shop/p/night-shift-ost-card.webp",
    gallery: ["/shop/p/night-shift-ost-main.webp"],
    accent: "#171a22",
  },
  {
    id: "cartridge-case",
    collection: "games",
    index: "18",
    title: "Cartridge Carry Case",
    shortTitle: "Cartridge Case",
    price: 26,
    tagline: "A hard case for twelve cartridges and the cable you always forget.",
    details: ["Holds 12 cartridges", "Hard shell, felt lining", "Mesh cable pocket"],
    image: "/shop/p/cartridge-case-card.webp",
    gallery: ["/shop/p/cartridge-case-main.webp"],
    accent: "#1e2126",
  },
  {
    id: "technical-mousepad",
    collection: "retro",
    index: "19",
    title: "Technical Drawing Mousepad",
    shortTitle: "Technical Mousepad",
    price: 22,
    tagline: "The exploded-view drawing from the tee, where your mouse can study it.",
    details: ["300 × 250 mm", "Stitched edge", "Natural rubber base"],
    image: "/shop/p/technical-mousepad-card.webp",
    gallery: ["/shop/p/technical-mousepad-main.webp"],
    accent: "#1a2233",
  },
  {
    id: "beige-keycaps",
    collection: "retro",
    index: "20",
    title: "Beige Box Keycap Set",
    shortTitle: "Beige Keycap Set",
    price: 64,
    tagline: "Two-tone beige and grey caps, like the keyboards that taught us to type.",
    details: ["PBT, dye-sublimated legends", "Fits MX-style switches", "ANSI and ISO kits included"],
    image: "/shop/p/beige-keycaps-card.webp",
    gallery: ["/shop/p/beige-keycaps-main.webp"],
    accent: "#2c2a25",
  },
];

/** The four hero products (first row of the home; drawn on the idle iMac screen). */
export const FEATURED = PRODUCTS.slice(0, 4);

/** The apparel wall's other collections: the Desktop Culture tee and hoodie with another print. Photos: scripts/optimize-shop.mjs. */
const FLOOR_GARMENTS: [slug: string, name: string, front: string, back: string][] = [
  ["arcade", "Arcade Culture", "arcade stick", "exploded arcade stick"],
  ["vinyl", "Vinyl Culture", "turntable", "exploded turntable"],
  ["street", "Street Culture", "skateboard", "exploded skateboard"],
];
for (const [slug, name, front, back] of FLOOR_GARMENTS) {
  const sizes = ["S", "M", "L", "XL"];
  const colors = [
    { id: "off-white", label: "Off-white", swatch: "#ece8df" },
    { id: "black", label: "Black", swatch: "#111214" },
  ];
  PRODUCTS.push(
    {
      id: `${slug}-tee`,
      ...garmentPhotos(`${slug}-tee`),
      collection: "apparel",
      index: String(PRODUCTS.length + 1),
      title: `${name} Tee`,
      shortTitle: `${name} Tee`,
      price: 35,
      tagline: `The block logo over the ${front}, on soft cotton.`,
      details: ["100% ring-spun cotton, 220 gsm", "Relaxed fit, true to size", `Front block logo and ${front}, back ${back}`],
      colors,
      sizes,
      accent: "#2a4fa0",
    },
    {
      id: `${slug}-hoodie`,
      ...garmentPhotos(`${slug}-hoodie`),
      collection: "apparel",
      index: String(PRODUCTS.length + 2),
      title: `${name} Hoodie`,
      shortTitle: `${name} Hoodie`,
      price: 70,
      tagline: `Heavyweight fleece with the ${back} across the back.`,
      details: ["400 gsm brushed cotton fleece", "Relaxed fit, true to size", `Chest block logo, back ${back}`],
      colors,
      sizes,
      accent: "#1c2740",
    },
  );
}


// ---- Build your setup (mockup 03) ------------------------------------------

/** `option` follows the finish chosen, where there is one to choose. */
export type SetupPart = { id: string; label: string; option: string; price: number };

export const SETUP_PARTS: SetupPart[] = [
  { id: "deck", label: "Deck", option: "8.25 in", price: 45 },
  { id: "grip", label: "Grip tape", option: "Classic black · 1 sheet", price: 8 },
  { id: "trucks", label: "Trucks", option: "pair", price: 28 },
  { id: "wheels", label: "Wheels", option: "set of 4", price: 20 },
  { id: "bearings", label: "Bearings", option: "Set of 8", price: 12 },
  { id: "hardware", label: "Hardware", option: "Complete set", price: 7 },
];

// ---- Cart ---------------------------------------------------------------------

export type CartItem = {
  key: string; // productId + variant
  productId: string;
  variant?: string; // e.g. "Off-white · M" or "Blue Label · Gold trucks"
  /** A complete as it was built, for its picture. */
  setup?: SavedSetup;
  qty: number;
};

/** One line of a completed order, frozen at purchase time (the cart is emptied afterwards). */
export type OrderLine = {
  key: string;
  title: string;
  collection: Collection;
  variant?: string;
  qty: number;
  /** Unit price in dollars. */
  price: number;
};

/** A completed demo purchase: what the vendor bags up and what the receipt lists. */
export type Order = {
  /** Receipt number, e.g. "R-482913". */
  number: string;
  /** Proves to the profile sign-in that the order was placed from this browser. Never shown. */
  claim?: string;
  /** ISO timestamp of the purchase. */
  placedAt: string;
  /** Name given for pick-up (may be empty). */
  name: string;
  lines: OrderLine[];
  items: number;
  total: number;
};

type CheckoutState = {
  isOpen: boolean;
  screen: ShopScreen;
  selectedId: string | null;
  cart: CartItem[];
  /** Set when the demo purchase completes; the walkthrough uses it for the handoff. */
  purchased: boolean;
  /** The latest completed purchase (null until the first one). */
  order: Order | null;
  /** Every purchase of this visit, oldest first; the receipt pages through them. */
  orders: Order[];
  /** The visitor took the bag off the counter: it is carried from then on and the way out opens. */
  pickedUp: boolean;
  /** The carried bag is lowered out of the view (the nav's "Bag" button). */
  bagAway: boolean;
  /** The Bag button: out of the view, or back in the hand. */
  toggleBag: () => void;
  receiptOpen: boolean;
  /** Number of the order whose receipt already came up by itself on the way out. */
  receiptShownFor: string | null;
  markReceiptShown: (number: string) => void;
  open: () => void;
  close: () => void;
  goTo: (screen: ShopScreen) => void;
  select: (productId: string) => void;
  addToCart: (productId: string, variant?: string, qty?: number, setup?: SavedSetup) => void;
  /** Set a line's total quantity (the product page's counter is the cart quantity). */
  setLineQty: (productId: string, variant: string | undefined, qty: number) => void;
  incQty: (key: string) => void;
  decQty: (key: string) => void;
  removeFromCart: (key: string) => void;
  /** `number` and `claim` are the receipt number and claim key the server issued for the stored order. */
  completePurchase: (name?: string, number?: string, claim?: string) => void;
  /** Take the bag the vendor put on the counter. */
  pickUp: () => void;
  openReceipt: () => void;
  /** The Receipt buttons: out of the bag, or back into it if it is already out. */
  toggleReceipt: () => void;
  closeReceipt: () => void;
  totalItems: () => number;
  totalPrice: () => number;
};

export const keyOf = (productId: string, variant?: string) => (variant ? `${productId}::${variant}` : productId);

/**
 * The purchases outlive a reload: orders, the bag state and the "already
 * shown" mark are kept in this browser (localStorage), nothing else is.
 * Restored after mount (`useCheckout.persist.rehydrate()` in ReceiptPanel),
 * never during render, so the server and first client render agree.
 */
export const useCheckout = create<CheckoutState>()(
  persist(
    (set, get) => ({
  isOpen: false,
  screen: "home",
  selectedId: null,
  cart: [],
  purchased: false,
  order: null,
  orders: [],
  pickedUp: false,
  bagAway: false,
  toggleBag: () => set((s) => (s.pickedUp ? { bagAway: !s.bagAway } : {})),
  receiptOpen: false,
  receiptShownFor: null,
  markReceiptShown: (number) => set({ receiptShownFor: number }),

  open: () => set((s) => ({ isOpen: true, screen: s.screen === "confirmed" ? "home" : s.screen })),
  close: () => set({ isOpen: false }),
  goTo: (screen) => set({ screen }),
  select: (productId) => {
    const p = productById(productId);
    set({ selectedId: productId, screen: p?.configurable ? "setup" : "product" });
  },

  addToCart: (productId, variant, qty = 1, setup) =>
    set((state) => {
      const key = keyOf(productId, variant);
      const existing = state.cart.find((c) => c.key === key);
      if (existing) {
        return { cart: state.cart.map((c) => (c.key === key ? { ...c, qty: c.qty + qty } : c)) };
      }
      return { cart: [...state.cart, { key, productId, variant, qty, setup }] };
    }),

  setLineQty: (productId, variant, qty) =>
    set((state) => {
      const key = keyOf(productId, variant);
      if (qty <= 0) return { cart: state.cart.filter((c) => c.key !== key) };
      if (state.cart.some((c) => c.key === key)) {
        return { cart: state.cart.map((c) => (c.key === key ? { ...c, qty } : c)) };
      }
      return { cart: [...state.cart, { key, productId, variant, qty }] };
    }),

  incQty: (key) => set((s) => ({ cart: s.cart.map((c) => (c.key === key ? { ...c, qty: c.qty + 1 } : c)) })),
  decQty: (key) =>
    set((s) => ({
      cart: s.cart.map((c) => (c.key === key ? { ...c, qty: c.qty - 1 } : c)).filter((c) => c.qty > 0),
    })),
  removeFromCart: (key) => set((s) => ({ cart: s.cart.filter((c) => c.key !== key) })),

  completePurchase: (name = "", number, claim) =>
    set((state) => {
      if (state.cart.length === 0) return {};
      const lines: OrderLine[] = state.cart.flatMap((c) => {
        const p = productById(c.productId);
        return p ? [{ key: c.key, title: p.title, collection: p.collection, variant: c.variant, qty: c.qty, price: p.price }] : [];
      });
      const order: Order = {
        number: number ?? `R-${String(Math.floor(Math.random() * 900000) + 100000)}`,
        claim,
        placedAt: new Date().toISOString(),
        name: name.trim(),
        lines,
        items: lines.reduce((n, l) => n + l.qty, 0),
        total: lines.reduce((n, l) => n + l.price * l.qty, 0),
      };
      // A new order means a new bag waiting on the counter.
      return { cart: [], screen: "confirmed", purchased: true, order, orders: [...state.orders, order], pickedUp: false, bagAway: false, receiptOpen: false };
    }),
  pickUp: () => set((s) => (s.order ? { pickedUp: true } : {})),
  openReceipt: () => set((s) => (s.order ? { receiptOpen: true } : {})),
  closeReceipt: () => set({ receiptOpen: false }),
  toggleReceipt: () => set((s) => (s.order ? { receiptOpen: !s.receiptOpen } : {})),

  totalItems: () => get().cart.reduce((sum, c) => sum + c.qty, 0),
  totalPrice: () =>
    get().cart.reduce((sum, c) => sum + (productById(c.productId)?.price ?? 0) * c.qty, 0),
    }),
    {
      name: "rectangles:orders",
      version: 1,
      skipHydration: true,
      partialize: (s) => ({ orders: s.orders, order: s.order, purchased: s.purchased, pickedUp: s.pickedUp, bagAway: s.bagAway, receiptShownFor: s.receiptShownFor }),
    },
  ),
);

export function productById(id: string | null): Product | undefined {
  if (!id) return undefined;
  return PRODUCTS.find((p) => p.id === id);
}

/** The picture of a product in the colour of a cart variant ("Black · M"), or its usual one. */
export function variantImage(p: Product, variant?: string) {
  const color = p.colors?.find((c) => c.label === variant?.split(" · ")[0]);
  const shot = color && p.colorShots?.[color.id];
  return (shot === undefined ? undefined : p.gallery?.[shot]) ?? p.image;
}

// Screenshot / test aid, like `window.__r3f`: always in dev, `?debug=1` in production.
if (typeof window !== "undefined" && (process.env.NODE_ENV !== "production" || new URLSearchParams(window.location.search).has("debug")))
  (window as unknown as { __checkout: unknown }).__checkout = useCheckout;
