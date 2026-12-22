/** Where the site lives when nothing else says so. */
const PRODUCTION = "https://rectangles-web.vercel.app";

/**
 * The site's own public address, from the deployment's settings and never
 * from a request: a sign-in link must not point wherever a forged Host
 * header says. `SITE_URL` wins if set; Vercel provides the rest (the
 * production domain, or the branch's own address on a preview).
 * Null outside a deployment, where the address depends on how the page was
 * reached (localhost, or the computer's IP from a phone).
 */
export function deployedUrl(): string | null {
  const { SITE_URL, VERCEL, VERCEL_ENV, VERCEL_BRANCH_URL, VERCEL_URL, VERCEL_PROJECT_PRODUCTION_URL } = process.env;
  if (SITE_URL) return SITE_URL.replace(/\/+$/, "");
  if (!VERCEL) return null;
  const host = VERCEL_ENV === "production" ? VERCEL_PROJECT_PRODUCTION_URL : (VERCEL_BRANCH_URL ?? VERCEL_URL);
  return host ? `https://${host}` : PRODUCTION;
}

/** For metadata, the sitemap and robots.txt, which are written at build time. */
export const publicUrl = () => deployedUrl() ?? PRODUCTION;
