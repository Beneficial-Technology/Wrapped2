"use client";

import { useRouter } from "next/navigation";
import { StoryDeck } from "./StoryDeck";
import type { WrapSnapshot } from "@/lib/types";

export function StoryPage({ snapshot, publicBase, closeHref, audience = "owner" }: { snapshot: WrapSnapshot; publicBase: string; closeHref: string; audience?: "owner" | "viewer" }) {
  const router = useRouter();
  return (
    <main id="main" className="min-h-svh bg-void">
      <StoryDeck snapshot={snapshot} publicBase={publicBase} onClose={() => router.push(closeHref)} audience={audience} />
    </main>
  );
}
