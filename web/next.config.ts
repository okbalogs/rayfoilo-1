import type { NextConfig } from "next";

/*
 * Two build targets:
 *   npm run build         the web app + API (Gemini planner), deployed to a Node host
 *   npm run build:mobile  a static export in out/ that Capacitor wraps as the Android app
 *
 * Static export cannot run Cache Components, image optimisation or POST route
 * handlers, so the mobile build turns those off and leaves out every `route.ts`
 * (pageExtensions only allows .tsx). The app then calls the deployed server
 * for /api/plan via NEXT_PUBLIC_API_BASE.
 */
const mobile = process.env.CAPACITOR_BUILD === "1";

const nextConfig: NextConfig = mobile
  ? {
      output: "export",
      trailingSlash: true,
      images: { unoptimized: true },
      pageExtensions: ["tsx"],
      cacheComponents: false,
      partialPrefetching: false,
      // Lets the code tell the app build apart at build time (src/lib/native/platform.ts).
      env: { NEXT_PUBLIC_NATIVE: "1" },
    }
  : {
      cacheComponents: true,
      partialPrefetching: true,
    };

nextConfig.turbopack = {
  rules: {
    "*.css": {
      loaders: ["@tailwindcss/turbopack"],
      as: "*.css",
    },
  },
};

export default nextConfig;
