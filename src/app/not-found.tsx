import Link from "next/link";

export default function NotFound() {
  return (
    <main id="main" className="flex min-h-svh flex-col items-center justify-center px-4 text-center">
      <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-coral">404 · No telemetry</p>
      <h1 className="mt-4 font-display text-3xl">Somehow, nothing is tracking this page.</h1>
      <Link href="/" className="mt-8 rounded-full bg-acid px-6 py-3 text-sm font-semibold text-void">Return to the marketing</Link>
    </main>
  );
}
