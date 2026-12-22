import { KEYFRAMES } from "@/scenes/store/keyframes";
import { HIDDEN_IN_MENU } from "@/stores/scroll";
import { Label, Section, SpecTable } from "./parts";

/** The numbers the experience is built on. */
export function SpecsSection() {
  return (
    <Section id="specs" title="Specs" subtitle="The measurements, formats and limits behind the walkthrough. Change one here only after changing it in the code it names.">
      <div className="grid md:grid-cols-2 gap-6">
        <SpecTable
          title="Space"
          rows={[
            ["Store shell", "12 × 10 × 4.2 m, real scale"],
            ["Units", "1 unit = 1 m, every model normalized"],
            ["Stops", `${KEYFRAMES.length} (${KEYFRAMES.filter((k) => !HIDDEN_IN_MENU.has(k.id)).length} in the menu)`],
            ["Look-around", "±50° per arrow or ← → key, never by mouse"],
            ["Accent light", "Cobalt at 5–10% of the picture"],
          ]}
        />
        <SpecTable
          title="Screens"
          rows={[
            ["Store on the iMac", "1280 × 720 logical px"],
            ["Store on phones", "Full screen, one column, ≤ 767 px wide"],
            ["Arcade screen", "256 × 216 px, nearest-neighbour"],
            ["Arcade clock", "Fixed 60 steps per second"],
            ["Arcade type", "5 × 7 bitmap font, integer scales"],
            ["Arcade on phones", "Full screen, upright or sideways, one player"],
          ]}
        />
        <SpecTable
          title="Asset formats"
          rows={[
            ["3D models", "GLB · meshopt + Draco · WebP textures"],
            ["Deck graphics", "512 × 2048 WebP (1:4, ends padded)"],
            ["Apparel prints", "2048 × 2048 WebP"],
            ["Product photos", "Card 712 × 446 · main 1706 × 1026 JPG"],
            ["Wall TV clips", "640 × 480 MP4, muted, ~3 MB each"],
            ["Images", "cwebp -q 90, visually lossless"],
          ]}
        />
        <SpecTable
          title="Motion"
          rows={[
            ["Menu glide", "1.6 s + 0.9 s per stop, 5 s max"],
            ["Direct flight", "1.5–3.2 s by distance"],
            ["Zoom onto the iMac", "1.3 s"],
            ["Store page change", "150 ms out · 380 ms in"],
            ["Receipt", "760 ms out of the bag, and back into it"],
            ["Panels", "220–320 ms, cubic-bezier(.2,.7,.2,1)"],
            ["Reduced motion", "No draw-in, no pulses, instant pages"],
          ]}
        />
        <SpecTable
          title="Panels"
          rows={[
            ["Receipt", "340 px wide, 9 px torn edge, 1.2° tilt"],
            ["Member card", "460 px wide, 3 px cobalt top rule"],
            ["Caption actions", "1.5 px border, 2 px radius"],
            ["Touch targets", "44 px minimum on phones"],
          ]}
        />
        <SpecTable
          title="Accounts and orders"
          rows={[
            ["Sign-in", "6-digit code or link by email, no password"],
            ["Code lifetime", "10 minutes, one use, 5 tries"],
            ["Session", "30 days, httpOnly cookie"],
            ["Handle", "3–14 letters, numbers or underscores; change it in Settings"],
            ["Email change", "Code sent to the new address; changes on confirm"],
            ["Ranking", "Top 10 per cabinet: handle or three initials, and the score"],
            ["Initials", "Three letters, no account; one entry per browser and initials"],
            ["Payments", "None — every purchase is a demo"],
          ]}
        />
        <SpecTable
          title="Rendering"
          rows={[
            ["Desktop", "Full quality always, pixel ratio up to 2"],
            ["Low tier", "Touch + small screen, or Save-Data"],
            ["Low tier cuts", "No shadows, one bloom pass, ratio ≤ 1.5"],
            ["While the camera moves", "Resolution drops, full again when still"],
            ["Debug", "?debug=1 shows the FPS panel"],
          ]}
        />
        <div className="border border-line rounded-sm bg-surface">
          <div className="px-4 py-3 border-b border-line">
            <Label>The walk — stops in order</Label>
          </div>
          <ol>
            {KEYFRAMES.map((k, i) => (
              <li key={k.id} className="grid grid-cols-[28px_minmax(0,1fr)_auto] gap-3 items-baseline px-4 py-2.5 border-b border-line last:border-b-0">
                <span className="font-mono text-mono-sm text-accent">{String(i + 1).padStart(2, "0")}</span>
                <span className="text-body-sm">
                  <span className="font-semibold">{k.title}</span>
                  <span className="text-fg-secondary"> — {k.body}</span>
                </span>
                <span className="font-mono text-[11px] text-fg-muted uppercase">{HIDDEN_IN_MENU.has(k.id) ? "after purchase" : "menu"}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Section>
  );
}
