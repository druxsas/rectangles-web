import type { Metadata } from "next";
import { Suspense } from "react";
import overlay from "@/lib/overlay.json";
import { DECK_INFO, readSetup, setupOf, setupVariant } from "@/stores/deckViewer";
import { EnterStore } from "./EnterStore";

/**
 * A saved skate setup as people share it. Social networks read this page and
 * get the picture of that very board (opengraph-image.tsx); a person is sent
 * straight on to the store, where the board hangs on the wall. It is a page
 * of its own so that the home stays static.
 */

export async function generateMetadata({ params }: PageProps<"/s/[code]">): Promise<Metadata> {
  const shared = readSetup((await params).code);
  if (!shared) return { title: "Rectangle's", robots: { index: false } };
  const [art, saved] = shared;
  const setup = setupOf(art, saved);
  const title = `${saved.name || DECK_INFO[setup.graphic].title} — a Rectangle's complete`;
  const description = `${setupVariant(setup)}. See it on the wall, turn it around, or build your own.`;
  return { title, description, robots: { index: false }, openGraph: { type: "website", siteName: "Rectangle's", title, description }, twitter: { card: "summary_large_image", title, description } };
}

async function Enter({ params }: Pick<PageProps<"/s/[code]">, "params">) {
  const { code } = await params;
  // A code that says nothing opens the store as usual.
  return <EnterStore href={readSetup(code) ? `/?setup=${encodeURIComponent(code)}` : "/"} />;
}

export default function SharedSetup({ params }: PageProps<"/s/[code]">) {
  return (
    <main className="min-h-svh flex items-center justify-center font-mono text-mono-sm uppercase tracking-wide" style={{ background: overlay.grounds.scene, color: overlay.text.muted }}>
      <Suspense>
        <Enter params={params} />
      </Suspense>
    </main>
  );
}
