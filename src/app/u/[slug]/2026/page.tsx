import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StoryPage } from "@/components/story/StoryPage";
import { BRAND } from "@/lib/copy";
import { getSessionUser } from "@/lib/session";
import { getSnapshot, publicBase } from "@/lib/snapshots";
import { store } from "@/lib/store";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const s = await getSnapshot(slug);
  if (!s) return { title: "Wrap not found", robots: { index: false } };
  const url = `${publicBase()}/u/${slug}/2026`;
  const title = `${s.displayName} is ${s.persona.name} · WRAPPED² 2026`;
  const description = `${s.totalHours.toLocaleString("en-US")} hours of volunteered data across ${Object.keys(s.platforms).length} apps, compiled into one Meta-Wrapped. Surveillance consensus reached. ${BRAND.byline}.`;
  const og = (ratio: string) => `/api/og?slug=${encodeURIComponent(slug)}&ratio=${ratio}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      url,
      title,
      description,
      siteName: BRAND.name,
      images: [
        { url: og("wide"), width: 1600, height: 900, alt: `${title} poster` },
        { url: og("square"), width: 1080, height: 1080, alt: `${title} square poster` },
      ],
    },
    twitter: { card: "summary_large_image", title, description, images: [og("wide")] },
  };
}

export default async function SharePage({ params }: { params: Params }) {
  const { slug } = await params;
  const s = await getSnapshot(slug);
  if (!s) notFound();
  // Anyone but the wrap's owner is a prospective user: lead with "make your own".
  const [user, wrap] = await Promise.all([getSessionUser(), store.getWrap(slug)]);
  const isOwner = !!user && !!wrap && wrap.userId === user.id;
  return <StoryPage snapshot={s} publicBase={publicBase()} closeHref={isOwner ? "/connect" : "/"} audience={isOwner ? "owner" : "viewer"} />;
}
