"use client";

import { useEffect } from "react";
import overlay from "@/lib/overlay.json";

/** Anything that breaks outside the 3D scene (which has its own way out: components/store/FlatStore). */
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="min-h-svh flex flex-col items-start justify-end p-6 md:p-12" style={{ background: overlay.grounds.scene, color: overlay.text.paper }}>
      <h1 className="font-display uppercase leading-[0.9] text-5xl md:text-7xl">Back in a minute</h1>
      <p className="mt-4 max-w-md text-body-md" style={{ color: overlay.text.caption }}>
        Something in the shop stopped working. Your bag and your saved setups are safe in this browser.
      </p>
      <button type="button" onClick={() => retry()} className="mt-6 font-mono text-mono-sm uppercase tracking-wide" style={{ height: 44, padding: "0 20px", borderRadius: 22, background: "#165dfa" }}>
        Try again
      </button>
    </main>
  );
}
