"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { COPY } from "@/lib/copy";

const base =
  "inline-flex min-h-12 items-center justify-center gap-3 rounded-full px-6 text-sm font-semibold tracking-wide transition-[background-color,color,transform,box-shadow] duration-300 ease-out active:scale-[0.98] disabled:opacity-60";

export function PrimaryCta({ signedIn, className = "", label = COPY.primaryCta }: { signedIn: boolean; className?: string; label?: string }) {
  return (
    <a
      href={signedIn ? "/connect" : "/api/auth/start"}
      className={`${base} bg-acid text-void shadow-[0_0_0_0_rgba(180,255,0,0.5)] hover:shadow-[0_0_40px_-4px_rgba(180,255,0,0.65)] ${className}`}
    >
      <span>{label}</span>
      <span aria-hidden className="font-mono text-xs">→</span>
    </a>
  );
}

export function DemoButton({ className = "", label = COPY.demoCta }: { className?: string; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          const res = await fetch("/api/auth/demo", { method: "POST" }).catch(() => null);
          if (res?.ok) router.push("/connect");
          else {
            setErr("Demo mode failed to boot. Ironic.");
            setBusy(false);
          }
        }}
        className={`${base} border border-bone/25 text-bone hover:border-bone/60 hover:bg-bone/5 ${className}`}
      >
        {busy ? "Fabricating a plausible year…" : label}
      </button>
      {err && <span role="alert" className="text-xs text-coral">{err}</span>}
    </span>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
      className="font-mono text-xs uppercase tracking-[0.2em] text-bone/50 hover:text-coral"
    >
      Sign out
    </button>
  );
}
