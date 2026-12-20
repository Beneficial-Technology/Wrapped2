import type { Metadata } from "next";
import { Verifier } from "./Verifier";

export const metadata: Metadata = { title: "Verifying", robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CallbackPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  return (
    <Verifier
      params={{ code: one(sp.code), state: one(sp.state), iss: one(sp.iss) }}
      upstreamError={one(sp.error) ?? null}
      errorDescription={one(sp.error_description) ?? null}
    />
  );
}
