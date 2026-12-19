import Link from "next/link";
import { BRAND } from "@/lib/copy";

export function SiteFooter() {
  return (
    <footer className="hairline border-t px-4 py-10 sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-bone/60">
          WRAPPED² · The Meta-Wrapped ·{" "}
          <a href={BRAND.bylineUrl} target="_blank" rel="noopener noreferrer" className="text-bone underline decoration-acid/60 underline-offset-4 hover:text-acid">
            {BRAND.byline}
          </a>
        </p>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 font-mono text-xs uppercase tracking-[0.2em] text-bone/50">
          <Link href="/connect" className="hover:text-acid">Connect</Link>
          <Link href="/wrap" className="hover:text-acid">Your Wrap</Link>
          <a href={BRAND.proofableUrl} target="_blank" rel="noopener noreferrer" className="hover:text-acid">Proofable</a>
        </nav>
      </div>
      <p className="mx-auto mt-6 max-w-7xl text-xs leading-relaxed text-bone/40">
        Not affiliated with Spotify, GitHub, Strava, Google, Letterboxd, Goodreads or Substack. They are busy making their own recaps.
      </p>
    </footer>
  );
}
