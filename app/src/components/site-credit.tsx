import { SITE_AUTHOR, SITE_CREATED } from "@/lib/version";

/**
 * The copyright line, with the author's name leading to their site. It opens
 * in a tab of its own: the walk through the store stays where it was.
 */
export function SiteCredit({ focusable = true }: { focusable?: boolean }) {
  return (
    <>
      © {SITE_CREATED}{" "}
      <a
        href={SITE_AUTHOR.url}
        target="_blank"
        rel="noopener"
        aria-label={`${SITE_AUTHOR.name}'s website (opens in a new tab)`}
        tabIndex={focusable ? undefined : -1}
        data-cursor="hover"
        // The padding is for fingers: 44 px without making the line taller.
        className="inline-block py-4 -my-4 underline underline-offset-4 decoration-1 hover:decoration-2"
        style={{ color: "#f7f7f3" }}
      >
        {SITE_AUTHOR.name}
      </a>
    </>
  );
}
