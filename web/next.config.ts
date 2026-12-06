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
const dev = process.env.NODE_ENV !== "production";

/*
 * Security headers for the website (the Android app is a local bundle, so these
 * don't apply there). The Content Security Policy only lets the page load code and
 * data from this site and Supabase; everything else (other scripts, framing,
 * plugins, form posts elsewhere) is refused. Next.js needs inline scripts to start
 * the page, so script-src keeps 'unsafe-inline' but never 'unsafe-eval' in production.
 */
function securityHeaders() {
  const supabase = (process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321").replace(/\/$/, "");
  const preview = process.env.VERCEL_ENV === "preview"; // Vercel's comment toolbar on preview deployments
  const csp = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}${preview ? " https://vercel.live" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:" + (preview ? " https://vercel.live https://vercel.com" : ""),
    "font-src 'self' data:" + (preview ? " https://vercel.live" : ""),
    `connect-src 'self' ${supabase} ${supabase.replace(/^http/, "ws")}${dev ? " ws: http://localhost:*" : ""}${preview ? " https://vercel.live wss://ws-us3.pusher.com" : ""}`,
    `frame-src ${preview ? "https://vercel.live" : "'none'"}`,
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "manifest-src 'self'",
    "worker-src 'self' blob:",
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  return [
    { key: "Content-Security-Policy", value: csp },
    { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
    { key: "X-DNS-Prefetch-Control", value: "on" },
  ];
}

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
      poweredByHeader: false,
      async headers() {
        return [{ source: "/:path*", headers: securityHeaders() }];
      },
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
