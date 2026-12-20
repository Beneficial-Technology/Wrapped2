import type { Metadata } from "next";
import { DemoButton, PrimaryCta, SignOutButton } from "@/components/AuthButtons";
import { SiteFooter } from "@/components/SiteFooter";
import { TopBar } from "@/components/TopBar";
import { COPY } from "@/lib/copy";
import { oauthCreds } from "@/lib/env";
import { displayNameFor, getSessionUser } from "@/lib/session";
import { publicBase } from "@/lib/snapshots";
import { store, storeKind } from "@/lib/store";
import type { ConnectionSummary } from "@/lib/types";
import { Dashboard } from "./Dashboard";

export const metadata: Metadata = { title: "Connect", robots: { index: false } };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ConnectPage({ searchParams }: { searchParams: SP }) {
  const user = await getSessionUser();
  const sp = await searchParams;

  if (!user) {
    return (
      <>
        <TopBar signedIn={false} />
        <main id="main" className="flex min-h-svh items-center justify-center px-4 py-32">
          <div className="max-w-xl text-center">
            <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-acid">Access control</p>
            <h1 className="mt-4 font-display text-3xl leading-tight">The surveillance needs a subject.</h1>
            <p className="mt-4 text-bone/65">Sign in with Proofable to use your real data, or try the demo. Neither asks for your email.</p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <PrimaryCta signedIn={false} />
              <DemoButton />
            </div>
            <p className="mt-6 text-xs text-bone/45">{COPY.proofable}</p>
          </div>
        </main>
        <SiteFooter />
      </>
    );
  }

  const conns = await store.listConnections(user.id);
  const latest = await store.latestWrap(user.id);
  const summaries: ConnectionSummary[] = conns.map((c) => ({ platform: c.platform, mode: c.mode, updatedAt: c.updatedAt, data: c.data }));
  const one = (k: string) => (Array.isArray(sp[k]) ? sp[k]![0] : (sp[k] as string | undefined));

  return (
    <>
      <TopBar signedIn right={<SignOutButton />} />
      <main id="main" className="px-4 pb-24 pt-28 sm:px-8 sm:pt-36">
        <Dashboard
          name={displayNameFor(user)}
          isDemo={user.isDemo}
          verified={!!user.verifiedAt}
          qHash={user.proofQHash}
          initial={summaries}
          latestWrap={latest ? { snapshot: latest.data, createdAt: latest.createdAt } : null}
          publicBase={publicBase()}
          oauthReady={{ spotify: !!oauthCreds("spotify"), github: !!oauthCreds("github"), strava: !!oauthCreds("strava") }}
          flash={{ connected: one("connected") ?? null, error: one("error") ?? null, platform: one("platform") ?? null, verified: one("verified") === "1", owner: one("owner") === "1", detail: one("detail")?.slice(0, 200) ?? null }}
          storeKind={storeKind}
          isDev={process.env.NODE_ENV !== "production"}
        />
      </main>
      <SiteFooter />
    </>
  );
}
