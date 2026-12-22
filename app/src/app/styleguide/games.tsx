import type { ReactNode } from "react";
import { MOVES, ROSTER, SKILLS, SPECIALS, SPECIAL_COST, type MoveId, type Special } from "@/games/fighter";
import { ROOFS } from "@/games/fighterArt";
import { CARS, CIRCUITS, NITROS, RANKED, RIVALS } from "@/games/racer";
import { AfterArt, CarArt, FinisherArt, MoveArt, RaceArt, RoofArt } from "./gameArt";
import { Label, Section, SpecTable, Specimen } from "./parts";

/** The two cabinet games: who and what is in them, how they are played, and how they are drawn. */

const nice = (s: string) => s.toLowerCase().replace(/(^|\s)\w/g, (c) => c.toUpperCase());

function Card({ title, note, children }: { title: string; note: ReactNode; children: ReactNode }) {
  return (
    <figure className="min-w-0">
      {children}
      <figcaption className="mt-2">
        <span className="block font-sans text-body-sm font-semibold leading-tight">{title}</span>
        <span className="block text-[13px] leading-snug text-fg-secondary mt-0.5">{note}</span>
      </figcaption>
    </figure>
  );
}

const SPECIAL_NOTE: Record<Special, string> = {
  throwFire: "A wave across the roof. Jump it, crouch under it or block high.",
  rise: "Off the ground, through anyone in the air. Open on the way down.",
  rush: "Charges from mid-range and knocks down.",
  board: "The board rolls along the floor. Jump it or block low.",
};
const FIGHTER_NOTE: Record<string, string> = { KOBA: "Even in everything", IVY: "Fastest, hits lightest", BRICK: "Slowest, hits hardest", OLLIE: "Quick, a little light" };

/** Move, how it is asked for, and what it is for. `by`: the fighter shown doing it. */
const MOVE_LIST: { id: MoveId; name: string; how: string; note: string; by: number }[] = [
  { id: "highPunch", name: "High punch", how: "High punch", note: "The quick one", by: 0 },
  { id: "lowPunch", name: "Low punch", how: "Low punch", note: "From one knee; gets under a high block", by: 1 },
  { id: "uppercut", name: "Uppercut", how: "Crouch + any punch", note: "Lifts them off their feet and catches jumpers", by: 2 },
  { id: "highKick", name: "High kick", how: "High kick", note: "At the head; misses anyone crouching", by: 3 },
  { id: "lowKick", name: "Low kick", how: "Low kick", note: "At the shin, short and fast", by: 0 },
  { id: "crouchKick", name: "Crouching kick", how: "Crouch + any kick", note: "Along the floor", by: 1 },
  { id: "spinHigh", name: "Spinning kick", how: "Back + any kick", note: "Slow to come round; knocks down", by: 2 },
  { id: "spinLow", name: "Spinning sweep", how: "Crouch, back + any kick", note: "Takes the legs away; knocks down", by: 3 },
];

function RumbleSection() {
  return (
    <Section id="rooftop-rumble" title="Rooftop Rumble" subtitle="Cabinet 01. A one-on-one fighter, best of three rounds. Everything on show here is drawn live by the game's own code.">
      <div className="space-y-12">
        <div>
          <Label>Fighters — {ROSTER.length}, each with a special of their own</Label>
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {ROSTER.map((f, i) => (
              <Card
                key={f.name}
                title={nice(f.name)}
                note={
                  <>
                    {FIGHTER_NOTE[f.name]}. <strong className="text-fg">{nice(f.call)}:</strong> {SPECIAL_NOTE[f.special]}
                  </>
                }
              >
                <MoveArt fighter={i} move={f.special} still={20 + MOVES[f.special].startup + 1} label={`${nice(f.name)} doing the ${nice(f.call)}`} />
              </Card>
            ))}
          </div>
        </div>

        <div>
          <Label>Moves — the same for everyone</Label>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
            {MOVE_LIST.map((m) => (
              <Card
                key={m.id}
                title={m.name}
                note={
                  <>
                    <span className="block font-mono text-[11px] text-accent uppercase">{m.how}</span>
                    {m.note}. <span className="whitespace-nowrap">Damage {MOVES[m.id].dmg}.</span>
                  </>
                }
              >
                <MoveArt fighter={m.by} move={m.id} still={20 + MOVES[m.id].startup + 1} label={`${nice(ROSTER[m.by].name)} doing the ${m.name.toLowerCase()}`} />
              </Card>
            ))}
          </div>
        </div>

        <div>
          <Label>Rooftops — and what is below them</Label>
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {ROOFS.flatMap((r, i) => [
              <Card key={r.name} title={nice(r.name)} note={r.below === "water" ? "Dawn over the docks, warm rim light" : "Midnight in the city, cold rim light"}>
                <RoofArt roof={i} />
              </Card>,
              <Card key={`${r.name}-end`} title={`${nice(r.name)} finisher`} note={r.below === "water" ? "Into the sea, and up again with a gull on top" : "Into the dumpster; its lid slams shut"}>
                <FinisherArt roof={i} loser={r.below === "water" ? 1 : 0} />
              </Card>,
            ])}
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <SpecTable
            title="Rules"
            rows={[
              ["Match", "Best of 3 rounds, 60 s each"],
              ["Levels", SKILLS.map((s) => nice(s.name)).join(" · ")],
              ["Practice", "No clock, no loser, not in the records"],
              ["Blocks", "Held; each stops attacks at its own height"],
              ["Special", `Down, forward + high punch · ${SPECIALS} a round`],
              ["Stamina", `${SPECIAL_COST}% of the blue bar per special; refills by itself, faster when hitting or hit`],
              ["Finisher", "After a match-winning K.O.: get close, any button"],
              ["Left alone", "Silent demo fights between title screens, never counted"],
            ]}
          />
          <SpecTable
            title="How it is drawn"
            rows={[
              ["Figures", "Posed skeletons, no sprite sheets"],
              ["Outline", "1 px, near-black, all round"],
              ["Rim light", "Top edges, in the colour of the rooftop's light"],
              ["Same fighter twice", "The second one wears their other colour"],
              ["On a hit", "The picture holds 4 to 14 steps, white flash, sparks"],
              ["Adding one", "A row in ROSTER, MOVES or ROOFS"],
            ]}
          />
        </div>
      </div>
    </Section>
  );
}

function Bars({ values }: { values: [string, number][] }) {
  return (
    <span className="mt-1.5 grid gap-1">
      {values.map(([name, share]) => (
        <span key={name} className="grid grid-cols-[56px_1fr] items-center gap-2 font-mono text-[11px] uppercase text-fg-muted">
          {name}
          <span className="block h-1.5 bg-surface-muted border border-line">
            <span className="block h-full bg-accent" style={{ width: `${Math.round(share * 100)}%` }} />
          </span>
        </span>
      ))}
    </span>
  );
}

const CAR_NOTE: Record<string, string> = { COMET: "Does it all", WEDGE: "Fastest, slides wide", PEPPER: "Grips and goes", BRUTE: "Strong, hard to hold" };
const RIVAL_NOTE: Record<string, string> = { VIPER: "Fastest of the three; gets in your way", DUKE: "Wanders, but never lifts in a corner", MOSS: "Steady, a little slower" };

function DriveSection() {
  const span = (key: "top" | "accel" | "grip", v: number) => {
    const all = CARS.map((c) => c[key]);
    const [lo, hi] = [Math.min(...all), Math.max(...all)];
    return 0.2 + (0.8 * (v - lo)) / (hi - lo);
  };
  return (
    <Section id="night-drive" title="Night Drive" subtitle="Cabinet 02. A road racer in the sprite-scaling mould: three laps against three rivals, alone or two on a split screen.">
      <div className="space-y-12">
        <div>
          <Label>Cars — {CARS.length} to pick from</Label>
          <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-4">
            {CARS.map((c, i) => (
              <Card
                key={c.name}
                title={nice(c.name)}
                note={
                  <>
                    {CAR_NOTE[c.name]}
                    <Bars values={[["Speed", span("top", c.top)], ["Accel", span("accel", c.accel)], ["Grip", span("grip", c.grip)]]} />
                  </>
                }
              >
                <CarArt shell={i} color={c.color} nitro label={`${nice(c.name)}, seen from behind, with nitro flames now and then`} />
              </Card>
            ))}
          </div>
        </div>

        <div>
          <Label>Circuits — {CIRCUITS.length}, dry or in the rain</Label>
          <div className="mt-4 grid sm:grid-cols-3 gap-4">
            <Card title={nice(CIRCUITS[0].name)} note={`Towers and neon at midnight.${RANKED === 0 ? " The one whose times are records." : ""}`}>
              <RaceArt circuit={0} rain={false} car={0} label="A race on City Loop" />
            </Card>
            <Card title={nice(CIRCUITS[1].name)} note="Cliffs, palms and the sea at sunset.">
              <RaceArt circuit={1} rain={false} car={1} label="A race on Coast Road" />
            </Card>
            <Card title="Rain" note="On either circuit: less grip, spray, and lamps mirrored on the road.">
              <RaceArt circuit={0} rain car={3} label="A race on City Loop in the rain" />
            </Card>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <div>
            <Label>Rivals</Label>
            <div className="mt-4 grid grid-cols-3 gap-4">
              {RIVALS.map((r) => (
                <Card key={r.name} title={nice(r.name)} note={RIVAL_NOTE[r.name]}>
                  <CarArt shell={r.shell} color={r.color} label={`${nice(r.name)}'s car, seen from behind`} />
                </Card>
              ))}
            </div>
          </div>
          <SpecTable
            title="Rules"
            rows={[
              ["Race", "3 laps · 3 rivals: Easy, Normal or Hard"],
              ["Nitro", `${NITROS} shots; the bottle in use drains as it burns`],
              ["Exhausts", "A pop, then short flames that die down"],
              ["Off the road", "Slows down to a quarter of top speed"],
              ["Dead heat", "Goes to the player"],
              ["Best time", "City Loop only: the circuits differ in length"],
              ["Adding one", "A row in CARS and SHELLS, CIRCUITS or RIVALS"],
            ]}
          />
        </div>
      </div>
    </Section>
  );
}

const TONES = { cobalt: ["#165dfa", "#fff"], ink: ["#17181c", "#f7f7f3"], ivory: ["#e9e6df", "#101113"] } as const;
function Round({ tone, dim, children }: { tone: keyof typeof TONES; dim?: boolean; children: ReactNode }) {
  const [background, color] = TONES[tone];
  return (
    <span
      style={{ display: "flex", alignItems: "center", justifyContent: "center", textAlign: "center", width: 58, height: 58, borderRadius: "50%", background, color, filter: dim ? "brightness(.42)" : undefined, boxShadow: "0 0 0 3px #0a0b0d,0 0 0 5px #7d8187,0 7px 0 5px #050608", fontFamily: "var(--font-display)", fontSize: 13, lineHeight: 1, textTransform: "uppercase" }}
    >
      {children}
    </span>
  );
}

function ControlsSection() {
  return (
    <Section id="game-controls" title="Game controls" subtitle="The cabinet has a stick, six buttons and Start. On a phone the game fills the screen and each one gets only the buttons it needs; keyboard layouts are under User flows.">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-8">
        <Specimen name="Stick" source="components/games/ArcadePlay.tsx" surface="scene">
          <span style={{ width: 104, height: 104, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: "radial-gradient(circle,#050608 30%,#15171b)", boxShadow: "0 0 0 3px #a9adb2,0 0 0 5px #0a0b0d" }}>
            <span style={{ width: 54, height: 54, borderRadius: "50%", background: "radial-gradient(circle at 34% 28%,#8db2ff,#165dfa 42%,#0b2f8f)" }} />
          </span>
        </Specimen>
        <Specimen name="Rooftop Rumble buttons" source="components/games/ArcadePlay.tsx" surface="scene">
          <span style={{ display: "grid", gridTemplateColumns: "repeat(3,auto)", gap: 16, alignItems: "center", paddingBottom: 6 }}>
            <Round tone="ivory">Special</Round>
            <span style={{ gridRow: "1 / 3", gridColumn: 2 }}>
              <Round tone="cobalt">Punch</Round>
            </span>
            <Round tone="cobalt">High kick</Round>
            <Round tone="ink">Block</Round>
            <Round tone="cobalt">Low kick</Round>
          </span>
        </Specimen>
        <Specimen name="Night Drive buttons" source="components/games/ArcadePlay.tsx" surface="scene">
          <span style={{ display: "flex", gap: 16, paddingBottom: 6 }}>
            <Round tone="ink">Brake</Round>
            <Round tone="cobalt">Nitro</Round>
          </span>
        </Specimen>
        <Specimen name="Button, not available" source="components/games/ArcadePlay.tsx" surface="scene">
          <Round tone="ivory" dim>
            Special
          </Round>
        </Specimen>
      </div>
      <div className="mt-10">
        <Label>After a game against the CPU</Label>
        <div className="mt-3 grid sm:grid-cols-2 gap-6 max-w-3xl">
          <Card title="Sign it" note="Three initials, with the stick, a finger or the keyboard. Asked for only when the game can get on the board, and never to a signed-in profile: it goes under its handle.">
            <AfterArt screen="name" label="Three initials being chosen after a race" />
          </Card>
          <Card title="Your place, and what next" note="The best six and, further down, your own line. Play again goes to the menu with everything as you left it; Exit steps away from the cabinet.">
            <AfterArt screen="board" label="The ranking after a race, with the player in ninth place" />
          </Card>
        </div>
      </div>
      <div className="mt-8">
        <Label>Rules</Label>
        <ul className="mt-3 space-y-1.5 text-body-sm text-fg-secondary list-disc pl-5 max-w-2xl">
          <li>In a menu one push of the stick is one step, and it has to come back to the middle before the next. Tapping a row works too.</li>
          <li>Crouching turns Punch and Block into their low versions. In Night Drive the car accelerates by itself and the stick only steers.</li>
          <li>A button that cannot be used now goes dim; it never disappears.</li>
          <li>Turning the phone or leaving the app holds the game. While a game fills the screen, the 3D store is not drawn.</li>
        </ul>
      </div>
      <div className="mt-8 grid md:grid-cols-2 gap-6">
        <SpecTable
          title="Sound"
          rows={[
            ["Source", "Made by code as it plays: no audio files"],
            ["Music", "One tune per game; silent while the shop's playlist is on"],
            ["Mute", "One button, remembered in the browser; the one in the menu also pauses the playlist and picks it up again"],
            ["Only one heard", "The cabinet being played"],
            ["From the shop floor", "Both cabinets, very low, by distance and side"],
            ["Under the playlist", "No game music; hits and other effects stay, at less than half"],
            ["The door", "Air as it swings, by how fast it moves, and a soft close"],
            ["When it starts", "At the first tap, click or key: browsers keep a page silent until then"],
          ]}
        />
        <SpecTable
          title="Felt and seen outside the screen"
          rows={[
            ["Vibration", "Android phones and controllers; iPhones cannot from the web"],
            ["Cabinet light", "Hits, K.O.s and nitro light the controls and marquee"],
            ["Screen", "A curved tube with scanlines"],
            ["On a computer", "The setup window shrinks to a bar once a game starts"],
          ]}
        />
      </div>
    </Section>
  );
}

export function GameSections() {
  return (
    <>
      <RumbleSection />
      <DriveSection />
      <ControlsSection />
    </>
  );
}
