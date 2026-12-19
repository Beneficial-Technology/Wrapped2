import type { Metadata } from "next";
import { StoryPage } from "@/components/story/StoryPage";
import { demoSnapshot, publicBase } from "@/lib/snapshots";

export const metadata: Metadata = {
  title: "Sample Story",
  description: "A sample Meta-Wrapped, no login required. Fabricated data, authentic sarcasm.",
  openGraph: { images: [{ url: "/api/og?slug=demo&ratio=wide", width: 1600, height: 900 }] },
};

export default function DemoPage() {
  return <StoryPage snapshot={demoSnapshot()} publicBase={publicBase()} closeHref="/" />;
}
