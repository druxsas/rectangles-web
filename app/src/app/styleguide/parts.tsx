import type { ReactNode } from "react";

/** Shared layout pieces of the styleguide. */

export function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 py-12 border-t border-line first:border-t-0 first:pt-0">
      <header className="mb-8 flex items-baseline justify-between gap-4 flex-wrap">
        <div>
          <h2 className="font-display text-heading-lg font-black uppercase tracking-tight">{title}</h2>
          {subtitle ? <p className="mt-1 text-body-sm text-fg-secondary max-w-xl">{subtitle}</p> : null}
        </div>
        <code className="font-mono text-mono-sm text-fg-muted uppercase">#{id}</code>
      </header>
      {children}
    </section>
  );
}

/** Small mono heading inside a section. */
export function Label({ children }: { children: ReactNode }) {
  return <h3 className="font-mono text-mono-sm text-fg-muted uppercase tracking-wide">{children}</h3>;
}

/**
 * One component on show: its name, the file it lives in, and the component
 * itself on the surface it is used on — `scene` (the dark walkthrough),
 * `store` (the paper of the iMac store) or the page.
 */
export function Specimen({ name, source, surface = "page", children }: { name: string; source: string; surface?: "scene" | "store" | "page"; children: ReactNode }) {
  const tile =
    surface === "scene"
      ? { background: "#0a0b0d", color: "#f7f7f3", borderColor: "rgba(247,247,243,.14)" }
      : surface === "store"
        ? { background: "#f4f3ef", color: "#17191b", borderColor: "#d6d8d5" }
        : undefined;
  return (
    <figure className="flex flex-col gap-3 min-w-0">
      <div className={`flex flex-wrap items-center justify-center gap-3 min-h-[132px] p-6 border rounded-sm ${tile ? "" : "border-line bg-surface"}`} style={tile}>
        {children}
      </div>
      <figcaption className="flex items-baseline justify-between gap-3 flex-wrap">
        <span className="font-sans text-body-sm font-semibold">{name}</span>
        <code className="font-mono text-[11px] text-fg-muted break-all">{source}</code>
      </figcaption>
    </figure>
  );
}

/** A two-column table of facts. */
export function SpecTable({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <div className="border border-line rounded-sm bg-surface">
      <div className="px-4 py-3 border-b border-line">
        <Label>{title}</Label>
      </div>
      <dl>
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 px-4 py-2.5 border-b border-line last:border-b-0">
            <dt className="text-body-sm text-fg-secondary">{k}</dt>
            <dd className="font-mono text-mono-sm m-0">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
