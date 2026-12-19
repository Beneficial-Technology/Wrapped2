import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { StoryPage } from "@/components/story/StoryPage";
import { getSessionUser } from "@/lib/session";
import { publicBase } from "@/lib/snapshots";
import { store } from "@/lib/store";

export const metadata: Metadata = { title: "Your Meta-Wrapped", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function WrapPage() {
  const user = await getSessionUser();
  if (!user) redirect("/connect");
  const wrap = await store.latestWrap(user.id);
  if (!wrap) redirect("/connect");
  return <StoryPage snapshot={wrap.data} publicBase={publicBase()} closeHref="/connect" />;
}
