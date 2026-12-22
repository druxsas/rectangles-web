import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/** Folders of /public the 3D store downloads from (canvas/assetUrl.ts adds the version to their addresses). */
const ASSET_DIRS = ["models", "textures", "draco", "video"];

/** Changes when any of those files does, so browsers can keep them for good and still get new ones. */
function assetVersion() {
  const hash = createHash("sha256");
  const add = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) add(file);
      else hash.update(entry.name).update(readFileSync(file));
    }
  };
  for (const dir of ASSET_DIRS) add(path.join(process.cwd(), "public", dir));
  return hash.digest("hex").slice(0, 10);
}

/**
 * What the page may load, and from where. Inline scripts stay allowed: the
 * home is a static page, and a nonce would mean rendering it for every
 * visit. `blob:` is how the Draco decoder and the 3D lettering start their
 * workers. Spotify is the only outsider (components/music/ListeningPanel).
 */
const preview = process.env.VERCEL_ENV === "preview" ? " https://vercel.live" : "";
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://open.spotify.com https://embed-cdn.spotifycdn.com${isDev ? " 'unsafe-eval'" : ""}${preview}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "media-src 'self' blob:",
  `connect-src 'self' data: blob:${isDev ? " ws:" : ""}${preview}`,
  "worker-src 'self' blob:",
  `frame-src 'self' https://open.spotify.com${preview}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Dev server only: lets phones on the same Wi-Fi open it by IP address.
  // Without this Next blocks them and the page stays on the intro logo.
  allowedDevOrigins: ["192.168.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  // In development files change under the same address: no version, no long cache.
  env: { NEXT_PUBLIC_ASSETS: isDev ? "" : assetVersion() },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
      {
        source: `/:dir(${ASSET_DIRS.join("|")})/:path*`,
        has: [{ type: "query", key: "v" }],
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
