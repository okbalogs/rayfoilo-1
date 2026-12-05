import type { NextConfig } from "next";

/*
 * Two build targets:
 *   npm run build         the website, deployed to any Node or static host
 *   npm run build:mobile  a static export in out/ that Capacitor wraps as the Android app
 *
 * Static export cannot run Cache Components, image optimisation or POST route
 * handlers, so the mobile build turns those off and leaves out every `route.ts`
 * (pageExtensions only allows .tsx). Both builds talk to Supabase directly
 * (NEXT_PUBLIC_SUPABASE_URL), so nothing needs a server of its own.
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
