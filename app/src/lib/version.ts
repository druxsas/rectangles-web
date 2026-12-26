/**
 * The site's version. Bump it with every update, together with "version"
 * in package.json:
 *   patch (1.0.x): small fixes and tweaks
 *   minor (1.x.0): a new feature or a notable visual change
 *   major (x.0.0): a substantial redesign or functional overhaul
 */
const SEMVER = "1.11.1";

/** As shown in the nav, menu sheet, footer and styleguide: "V1.0", "V1.0.1", "V1.1"… */
export const SITE_VERSION = `V${SEMVER.replace(/\.0$/, "")}`;

/** The year the project was created, for the copyright line. */
export const SITE_CREATED = 2026;

/** Who made it, and their own site: the credit in the footer and the styleguide (components/site-credit). */
export const SITE_AUTHOR = { name: "Daniel Rolón", url: "https://doizyn.com" };
