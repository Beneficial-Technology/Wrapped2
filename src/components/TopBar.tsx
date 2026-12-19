import Link from "next/link";

export function TopBar({ signedIn, right }: { signedIn: boolean; right?: React.ReactNode }) {
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:px-8 sm:pt-6">
      <div className="pointer-events-auto mx-auto flex max-w-7xl items-center justify-between gap-4">
        <Link href="/" className="font-display text-sm tracking-[0.08em] text-bone" aria-label="WRAPPED² home">
          WRAPPED<span className="text-acid">²</span>
        </Link>
        <div className="flex items-center gap-4">
          {right}
          <a
            href={signedIn ? "/connect" : "/api/auth/start"}
            className="rounded-full border border-bone/20 bg-void/60 px-4 py-2 font-mono text-[11px] uppercase tracking-[0.2em] text-bone backdrop-blur-md transition-colors hover:border-acid hover:text-acid"
          >
            {signedIn ? "Dashboard" : "Sign in"}
          </a>
        </div>
      </div>
    </header>
  );
}
