import { AppEntry } from "@/components/AppEntry";
import { Hero } from "@/components/landing/Hero";
import { Nav } from "@/components/landing/Nav";
import { FAQ, Features, Footer, How, Overspend, Pricing, Score, Strip } from "@/components/landing/Sections";
import { IS_APP } from "@/lib/native/platform";

export default function Home() {
  // The Android app opens like an app, not a website: no landing page.
  if (IS_APP) return <AppEntry />;
  return (
    <main className="overflow-x-clip">
      <Nav />
      <Hero />
      <Strip />
      <How />
      <Overspend />
      <Score />
      <Features />
      <Pricing />
      <FAQ />
      <Footer />
    </main>
  );
}
