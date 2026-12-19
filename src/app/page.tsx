import Link from "next/link";
import { DemoButton, PrimaryCta } from "@/components/AuthButtons";
import { Hero } from "@/components/landing/Hero";
import { Playground } from "@/components/landing/Playground";
import { Premise } from "@/components/landing/Premise";
import { Reel } from "@/components/landing/Reel";
import { Trajectory } from "@/components/landing/Trajectory";
import { SiteFooter } from "@/components/SiteFooter";
import { SmoothScroll } from "@/components/SmoothScroll";
import { TopBar } from "@/components/TopBar";
import { BRAND, COPY } from "@/lib/copy";
import { DEMO_DATA } from "@/lib/demo";
import { buildSnapshot } from "@/lib/engine";
import { getSessionUser } from "@/lib/session";
import { publicBase } from "@/lib/snapshots";
import { store } from "@/lib/store";
import { PLATFORMS, type PlatformDataMap } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getSessionUser();
  const conns = user ? await store.listConnections(user.id) : [];

  // Landing visuals use the visitor's own data once they have all six, otherwise demo numbers.
  const mine = Object.fromEntries(conns.map((c) => [c.platform, c.data])) as Partial<PlatformDataMap>;
  const data = (PLATFORMS.every((p) => mine[p]) ? mine : DEMO_DATA) as PlatformDataMap;
  const snap = buildSnapshot({ slug: "landing", displayName: "", platforms: data, proof: { verified: false, qHash: null }, isDemo: true });

  return (
    <>
      <SmoothScroll />
      <TopBar signedIn={!!user} />
      <main id="main">
        <Hero
          signedIn={!!user}
          syncedCount={conns.length}
          proofStatus={user?.proofQHash ? "verified" : user?.isDemo ? "demo" : "standby"}
        />
        <Premise />
        <Trajectory hours={snap.hoursByPlatform} />
        <Reel data={data} totalHours={snap.totalHours} />
        <Playground publicBase={publicBase()} />

        <section aria-labelledby="cta-title" className="px-4 pb-32 pt-8 sm:px-8">
          <div className="mx-auto flex max-w-5xl flex-col items-center rounded-[36px] border border-bone/12 bg-void-2 px-6 py-16 text-center sm:py-24">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">{"// 05 · Final boarding call"}</p>
            <h2 id="cta-title" className="mt-4 max-w-3xl text-balance font-display text-2xl leading-tight sm:text-4xl">
              Your apps already made the slides. We just stapled them together.
            </h2>
            <p className="mt-5 max-w-xl text-bone/65">{COPY.proofable}</p>
            <div className="mt-10 flex flex-col items-center gap-3 sm:flex-row">
              <PrimaryCta signedIn={!!user} />
              <DemoButton />
            </div>
            <Link href="/demo" className="mt-6 font-mono text-xs uppercase tracking-[0.2em] text-bone/60 underline-offset-4 hover:text-acid hover:underline">
              Or just watch a sample story →
            </Link>
            <a href={BRAND.bylineUrl} target="_blank" rel="noopener noreferrer" className="mt-10 font-mono text-[11px] uppercase tracking-[0.24em] text-bone/45 hover:text-acid">
              {BRAND.byline}
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
