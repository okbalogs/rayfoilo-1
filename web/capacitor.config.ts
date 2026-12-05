import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.rayfolio.app",
  appName: "RAYFOLIO",
  webDir: "out",
  backgroundColor: "#F4FBF7",
  android: {
    // Bank alerts come from the native notification listener, not the web layer.
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      // Edge-to-edge on every Android WebView: insets are exposed as --safe-area-inset-* CSS vars
      // (older WebViews report env(safe-area-inset-*) as 0). Used by the .pt-safe/.pb-safe helpers.
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
      style: "LIGHT",
    },
    SplashScreen: {
      // Kept up until the first screen has rendered; NativeShell hides it.
      launchAutoHide: false,
      launchShowDuration: 3000,
      backgroundColor: "#041814",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
  },
};

export default config;
