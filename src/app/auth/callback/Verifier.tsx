"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { COPY } from "@/lib/copy";

type Params = { qHash?: string; proofId?: string; session?: string; address?: string };

const STEPS = ["Receiving proof from Proofable", "Checking it server-side", "Confirming you are you", "Issuing session"];

export function Verifier({ params, upstreamError }: { params: Params; upstreamError: string | null }) {
  const router = useRouter();
  const started = useRef(false);
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(
    upstreamError ? "Proofable sent you back without a proof. Probably a cancelled verification." : !params.qHash && !params.proofId ? "No proof arrived. Sign in again to restart." : null,
  );

  useEffect(() => {
    if (started.current || error) return;
    started.current = true;
    const t = window.setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 2)), 650);
    (async () => {
      const body = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
      const res = await fetch("/api/auth/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
      window.clearInterval(t);
      const json = res ? await res.json().catch(() => ({})) : {};
      if (res?.ok) {
        setStep(STEPS.length - 1);
        window.setTimeout(() => router.replace("/connect?verified=1"), 600);
      } else {
        setError(json.error ?? "Verification failed. The server and Proofable could not agree on who you are.");
      }
    })();
    return () => window.clearInterval(t);
  }, [params, error, router]);

  return (
    <main id="main" className="flex min-h-svh items-center justify-center px-4">
      <div className="w-full max-w-md rounded-[28px] border border-bone/12 bg-void-2 p-8">
        <p className="font-mono text-[11px] uppercase tracking-[0.3em] text-cyan">Proofable handshake</p>
        <h1 className="mt-3 font-display text-2xl">{error ? "Verification stalled" : "Telemetry confirmed…"}</h1>
        {error ? (
          <>
            <p role="alert" className="mt-4 text-sm leading-relaxed text-coral">{error}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="/api/auth/start" className="rounded-full bg-acid px-5 py-3 text-sm font-semibold text-void">Try again</a>
              <Link href="/" className="rounded-full border border-bone/20 px-5 py-3 text-sm">Back home</Link>
            </div>
          </>
        ) : (
          <ol className="mt-6 flex flex-col gap-3">
            {STEPS.map((s, i) => (
              <li key={s} className={`flex items-center gap-3 font-mono text-xs uppercase tracking-[0.15em] transition-colors ${i <= step ? "text-bone" : "text-bone/30"}`}>
                <span className={`h-2 w-2 rounded-full ${i < step ? "bg-acid" : i === step ? "animate-pulse bg-cyan" : "bg-bone/20"}`} />
                {s}
              </li>
            ))}
          </ol>
        )}
        <p className="mt-8 text-xs leading-relaxed text-bone/45">{COPY.proofable}</p>
      </div>
    </main>
  );
}
