"use client";

import { useEffect } from "react";

/** Goes on to the store, leaving no step behind for the Back button. */
export function EnterStore({ href }: { href: string }) {
  useEffect(() => window.location.replace(href), [href]);
  return <a href={href}>Opening the store…</a>;
}
