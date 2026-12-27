import type { ReactNode } from "react";
import { Chip } from "@/components/chip";
import { Label, Section } from "./parts";

/**
 * User flows: what a visitor does, step by step, to get each thing the
 * store offers. Each flow names the stop it starts at, what it ends with
 * and where the result is kept.
 */

type Flow = {
  id: string;
  title: string;
  /** The stop where it starts, as the menu names it. */
  stop: string;
  /** Anchor of that stop on the home page. */
  anchor: string;
  intro: string;
  steps: [title: string, detail: string][];
  result: string;
  kept: string;
  extra?: ReactNode;
};

function Keys({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid sm:grid-cols-2 gap-x-8">
      {rows.map(([action, keys]) => (
        <div key={action} className="flex items-baseline justify-between gap-4 py-1.5 border-b border-line">
          <dt className="text-body-sm text-fg-secondary">{action}</dt>
          <dd className="m-0 flex gap-1 flex-wrap justify-end">
            {keys.split(" ").map((k, i) => (
              <kbd key={i} className="font-mono text-[11px] px-1.5 py-0.5 border border-line-strong rounded-xs bg-surface-muted">
                {k}
              </kbd>
            ))}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const FLOWS: Flow[] = [
  {
    id: "flow-rumble",
    title: "Play Rooftop Rumble",
    stop: "03 Games",
    anchor: "games",
    intro: "A one-on-one fight on a rooftop, best of three rounds against the clock. One player fights the CPU; two share the keyboard or use controllers. On a phone, one player with the controls on screen.",
    steps: [
      ["Walk to Games", "Scroll, or pick 03 Games in the menu."],
      ["Pick cabinet 01", "Click the Play ring above the cabinet by the window. The camera moves square onto its screen; on a phone, Tap to play and the game fills it."],
      ["Set the players", "One or two; keyboard or controller for each. The layout lights up as you press, so you can check your keys. Phones skip this step."],
      ["Pick your fight", "Press Start (Enter), then choose fighter, rival, skill and rooftop. Practice has no clock and does not count."],
      ["Win two rounds", "Blocks are held and only stop attacks at their own height. Crouch + punch is an uppercut; back + kick, a spinning kick. Down, then forward + high punch is your special: three a round, with the blue bar at least half full."],
      ["Finish it", "After the K.O., get close and press any button to throw them off the roof: into the dumpster downtown, into the sea at the harbour."],
      ["Sign it", "Press a button after the verdict and enter three initials with the stick or the keyboard. Signed in, your handle signs for you."],
      ["See your place", "The ranking shows where you stand by wins. Then choose Play again or Exit."],
    ],
    result: "YOU WIN or YOU LOSE on the cabinet. A fight against the CPU counts as a win or a loss in your records.",
    kept: "This browser straight away; your profile once you are signed in.",
    extra: (
      <Keys
        rows={[
          ["Move, jump, crouch", "← → ↑ ↓"],
          ["High punch · block · kick", "A S D"],
          ["Low punch · block · kick", "Z X C"],
          ["Uppercut", "↓ + A"],
          ["Spinning kick (facing right)", "← + D"],
          ["Spinning sweep (facing right)", "↓ ← + D"],
          ["Special (facing right)", "↓ → A"],
          ["Start", "Enter"],
          ["Two players — P1", "W A S D + R T Y / F G H"],
          ["Two players — P2", "Arrows + U I O / J K L"],
        ]}
      />
    ),
  },
  {
    id: "flow-drive",
    title: "Play Night Drive",
    stop: "03 Games",
    anchor: "games",
    intro: "Three laps of the city at night or the coast at sunset, against three rivals. The map shows the track and where everyone is.",
    steps: [
      ["Walk to Games", "Scroll, or pick 03 Games in the menu."],
      ["Pick cabinet 02", "Click the Play ring above the cabinet on the skate side; on a phone, Tap to play."],
      ["Set the players", "One or two, keyboard or controller. Two players race on a split screen. Phones skip this step."],
      ["Set up the race", "Press Start (Enter), then choose circuit, weather, rivals and car."],
      ["Start", "Press Start again and wait for the count: 3, 2, 1, GO!"],
      ["Race three laps", "Hold accelerate, brake into the curves, and spend your three nitros on the straights: the bottles show what is left."],
      ["Read the results", "The table lists every car with its time. Press a button to go on."],
      ["Sign it", "On City Loop, enter three initials for your time. Signed in, your handle signs for you."],
      ["See your place", "The ranking shows where you stand by best time. Then choose Play again or Exit."],
    ],
    result: "Your place and your time. Racing alone, the race is counted, and on City Loop a faster time replaces your best.",
    kept: "This browser straight away; your profile once you are signed in.",
    extra: (
      <Keys
        rows={[
          ["Steer", "← →"],
          ["Accelerate", "Z"],
          ["Brake", "X"],
          ["Nitro (3 per race)", "A"],
          ["Start", "Enter"],
        ]}
      />
    ),
  },
  {
    id: "flow-record",
    title: "Save your record",
    stop: "Any",
    anchor: "games",
    intro: "Records are made the moment a single-player game ends. Three initials put them in the store's ranking; a profile carries them to any device, under your handle.",
    steps: [
      ["Play against the CPU", "Every finished single-player game is counted in this browser, signed in or not."],
      ["Buy something", "Profiles are offered after a purchase: sign-in codes are only sent to visitors who have bought here."],
      ["Open Profile", "The pill in the menu (Sign in until you have a purchase or a session), or Create your profile on your way out of the store."],
      ["Confirm your email", "Type an email you can open now. A six-digit code arrives; type it, or use the link in that email."],
      ["Pick your handle", "3 to 14 letters, numbers or underscores. It is the only thing other visitors see."],
      ["See your card", "Records, Purchases, Ranking and Settings, with Play the arcades and Go to the shop on top. Games played before signing in are added by themselves."],
      ["Come back later", "Signed out, or on another device: open the pill, type your email, and a new code arrives. No purchase needed the second time."],
    ],
    result: "A member card with your wins, losses, streaks and best time, and your place in the top 10 of each cabinet.",
    kept: "The store's database. Change your handle or email, or delete the profile, in Settings; sign out from the foot of the card.",
  },
  {
    id: "flow-deck",
    title: "Customize a deck, save it, buy it",
    stop: "04 Skate",
    anchor: "skate",
    intro: "Every complete on the wall is the same board with a different graphic. Taken off the wall it can be changed part by part, kept, shared and bought.",
    steps: [
      ["Pick a deck", "Click a complete on the wall. It floats in front of you; drag anywhere to turn it any way round, or use the arrows beside it."],
      ["Take it apart", "Exploded view separates deck, grip, trucks, wheels and hardware."],
      ["Make it yours", "Step through the graphics, then choose truck finish, wheel colour, the colour of the top and a grip mark at the nose or the tail. Each part is a tab, and the deck turns to show the one being changed. Beside it: built or exploded, zoom, and the turn pad."],
      ["Name and save", "Type a name and press Save setup. Close without saving and the store asks first."],
      ["Share it", "Share gives a link that shows your setup on the wall to whoever opens it."],
      ["Add to cart", "The price pill under the deck. It goes in as the Complete, with your choices listed."],
      ["Find it online", "The online store shows your board as the Complete, opens Build your setup on it, and pictures it in the cart. The same graphics and colours can be changed there."],
      ["Pay at the counter", "Checkout happens on the iMac — see Buy from the store."],
    ],
    result: "Your setup hanging on the wall in place of the stock one, and a Complete in the cart described exactly as you built it.",
    kept: "Saved setups: this browser, and the link. The purchase: your receipt and your profile.",
  },
  {
    id: "flow-parts",
    title: "Look at a part and buy it",
    stop: "04 Skate",
    anchor: "skate",
    intro: "The panel beside the boards has what the online store sells for skating besides completes: bare decks in every graphic, grip tape, trucks and wheels.",
    steps: [
      ["Go to the panel", "It is to the left of the boards. On a phone, See the parts takes you there and Back to the boards returns."],
      ["Pick a part", "Click it. It floats in front of you; drag, or use the arrows and the zoom beside it, to see it from every side."],
      ["Add to cart", "The price pill under the part. Add another to take more than one."],
      ["Watch the count", "The cart in the navigation says how many items you carry, from anywhere in the shop. Click it to walk to the counter with the cart open."],
    ],
    result: "The part in your cart, the same product the online store lists.",
    kept: "The cart lasts for this visit. The purchase: your receipt and your profile.",
  },
  {
    id: "flow-records",
    title: "Look at a record and buy it",
    stop: "05 Music",
    anchor: "music",
    intro: "The panel over the record crate has what the online store sells for listening: both Sessions, the slipmat and the stylus.",
    steps: [
      ["Go to the panel", "It is to the left of the turntable. On a phone, See the records takes you there and Back to the turntable returns."],
      ["Pick a piece", "Click it. It floats in front of you; Record slides a record out of its sleeve. Drag, or use the arrows and the zoom beside it, to see the back."],
      ["Add to cart", "The price pill under the piece. Add another to take more than one."],
    ],
    result: "The piece in your cart, the same product the online store lists.",
    kept: "The cart lasts for this visit. The purchase: your receipt and your profile.",
  },
  {
    id: "flow-music",
    title: "Play music",
    stop: "05 Music",
    anchor: "music",
    intro: "The turntable plays the shop's playlist, Rectangle's Sessions, through Spotify's own player.",
    steps: [
      ["Walk to Music", "Scroll, or pick 05 Music in the menu."],
      ["Click the turntable", "The camera moves onto it, the record spins and the playlist window opens."],
      ["Pick a track", "It plays right there. Signed in to Spotify you hear full tracks; otherwise 30-second previews."],
      ["Keep walking", "Close the window and the music goes on through the store."],
      ["Pause or come back", "The small pill pauses and resumes, and brings the playlist back."],
    ],
    result: "Music for the rest of the visit.",
    kept: "Nothing: playback belongs to Spotify. There is no volume control here — pause is the silence.",
  },
  {
    id: "flow-store",
    title: "Buy from the store",
    stop: "07 Shop",
    anchor: "shop",
    intro: "The iMac behind the counter runs the online store. On a computer the page is on its display; on a phone it opens full screen.",
    steps: [
      ["Click the iMac", "The camera moves in to the screen. Back to the space, or Esc, returns you to the shop floor."],
      ["Find something", "Browse Selected finds, filter by collection, or press the magnifier: the search completes what you type with what the shop has, and Enter goes straight to it."],
      ["Choose and add", "Colour, size and quantity where they apply, then Add to cart."],
      ["Check out", "Cart, then Checkout: a name for pick-up, your email and your consent to send the order."],
      ["Complete the demo purchase", "No card is asked for and nothing is charged."],
      ["Pick up your bag", "William slides the bag across the counter. Take your bag, then leave the store. Bag in the menu puts it out of the way, and brings it back."],
      ["Keep the receipt", "It opens by itself outside, and stays one tap away under Receipt in the menu."],
    ],
    result: "A bag in hand, a receipt per purchase, and the way out of the store unlocked.",
    kept: "The order goes to the studio; receipts stay in this browser and on your profile.",
  },
  {
    id: "flow-apparel",
    title: "Buy a tee or a hoodie",
    stop: "06 Apparel",
    anchor: "apparel",
    intro: "Four collections hang on the steel: a tee on the top row and its hoodie below, each with the collection's print.",
    steps: [
      ["Walk to Apparel", "Scroll, or pick 06 Apparel in the menu."],
      ["Pick a garment", "Click it. It comes off its peg and turns in front of you; drag to see the back print."],
      ["Choose the colour", "Off-white or black. The garment changes as you choose."],
      ["Choose the size", "S to XL."],
      ["Add to cart", "The price pill under the garment. Add another to take more than one."],
      ["Pay at the counter", "Checkout happens on the iMac — see Buy from the store."],
    ],
    result: "The garment in your cart in the colour and size you chose.",
    kept: "The cart lasts for the visit; the purchase stays on your receipt and your profile.",
  },
];

export function FlowsSection() {
  return (
    <Section
      id="flows"
      title="User flows"
      subtitle="What a visitor does to get each thing the store offers. Steps use the words on screen, so the guide and the interface can be checked against each other."
    >
      <nav className="mb-10 flex flex-wrap gap-2" aria-label="Flows">
        {FLOWS.map((f, i) => (
          <a key={f.id} href={`#${f.id}`} className="font-mono text-mono-sm uppercase px-2.5 py-1 border border-line rounded-xs text-fg-secondary hover:text-fg hover:border-line-strong">
            {String(i + 1).padStart(2, "0")} {f.title}
          </a>
        ))}
      </nav>
      <div className="space-y-14">
        {FLOWS.map((f, i) => (
          <article key={f.id} id={f.id} className="scroll-mt-24">
            <header className="flex items-start justify-between gap-6 flex-wrap">
              <div className="max-w-2xl">
                <p className="font-mono text-mono-sm text-accent uppercase tracking-wide">Flow {String(i + 1).padStart(2, "0")}</p>
                <h3 className="font-display text-heading-lg font-black uppercase tracking-tight mt-1">{f.title}</h3>
                <p className="mt-2 text-body-md text-fg-secondary">{f.intro}</p>
              </div>
              <div className="flex items-center gap-3 flex-wrap">
                <Chip tone="neutral">Starts at · {f.stop}</Chip>
                <a href={`/#${f.anchor}`} className="font-mono text-mono-sm uppercase underline underline-offset-4 text-fg-secondary hover:text-fg">
                  Open the store there →
                </a>
              </div>
            </header>

            <ol className="mt-6 grid sm:grid-cols-2 lg:grid-cols-3 border-t border-l border-line list-none p-0">
              {f.steps.map(([title, detail], n) => (
                <li key={title} className="bg-surface p-5 border-r border-b border-line">
                  <span className="font-display text-heading-md font-black text-accent leading-none">{n + 1}</span>
                  <p className="mt-2 font-sans text-body-md font-semibold leading-snug">{title}</p>
                  <p className="mt-1 text-body-sm text-fg-secondary">{detail}</p>
                </li>
              ))}
            </ol>

            <div className="mt-4 grid md:grid-cols-2 gap-4">
              <div className="border border-line rounded-sm p-4">
                <Label>Ends with</Label>
                <p className="mt-2 text-body-sm">{f.result}</p>
              </div>
              <div className="border border-line rounded-sm p-4">
                <Label>Where it is kept</Label>
                <p className="mt-2 text-body-sm">{f.kept}</p>
              </div>
            </div>

            {f.extra ? (
              <div className="mt-4 border border-line rounded-sm p-4">
                <Label>Keyboard, one player</Label>
                <div className="mt-2">{f.extra}</div>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </Section>
  );
}
