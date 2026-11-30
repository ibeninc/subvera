import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Cache Components stays off: it hangs requests on Cloudflare Workers (opennextjs-cloudflare#1450),
  // and every app screen loads its data in the browser, so it gained nothing here.
  // Keep the dev badge clear of the sidebar's account row.
  devIndicators: { position: "bottom-right" },
  // Overview, Documents and Reports were folded into Reviews and Archive.
  async redirects() {
    return [
      { source: "/dashboard", destination: "/reviews", permanent: false },
      { source: "/documents", destination: "/reviews", permanent: false },
      { source: "/reports", destination: "/archive", permanent: false },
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
