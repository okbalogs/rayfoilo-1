import type { Metadata, Viewport } from "next";
import { Archivo, Geist } from "next/font/google";
import { NativeShell } from "@/components/NativeShell";
import { StoreProvider } from "@/lib/store";
import "./globals.css";

const archivo = Archivo({ variable: "--font-archivo", subsets: ["latin"], axes: ["wdth"] });
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });

export const metadata: Metadata = {
  title: {
    default: "RAYFOLIO — Give Your Money A Job",
    template: "%s · RAYFOLIO",
  },
  description:
    "Behavioural money discipline for Nigerian earners. Plan your money, understand your behaviour, make better financial decisions.",
};

export const viewport: Viewport = {
  themeColor: "#00E599",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${archivo.variable} ${geist.variable}`}>
      <body className="min-h-dvh">
        <StoreProvider>
          <NativeShell />
          {children}
        </StoreProvider>
      </body>
    </html>
  );
}
