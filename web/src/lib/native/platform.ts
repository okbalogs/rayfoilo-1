/** True in the Capacitor build (set by next.config.ts), inlined at build time. */
export const IS_APP = process.env.NEXT_PUBLIC_NATIVE === "1";

/** Where "home" is: the marketing page on the web, the app's home screen in the app. */
export const HOME = IS_APP ? "/app" : "/";
