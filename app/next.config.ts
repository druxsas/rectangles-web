import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Dev server only: lets phones on the same Wi-Fi open it by IP address.
  // Without this Next blocks them and the page stays on the intro logo.
  allowedDevOrigins: ["192.168.*.*"],
  cacheComponents: true,
  partialPrefetching: true,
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
