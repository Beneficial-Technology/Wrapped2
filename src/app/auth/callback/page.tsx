import type { Metadata } from "next";
import { Verifier } from "./Verifier";

export const metadata: Metadata = { title: "Verifying", robots: { index: false } };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function CallbackPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const params = {
    qHash: one(sp.qHash) ?? one(sp.qhash),
    proofId: one(sp.proofId) ?? one(sp.proof_id),
    session: one(sp.session) ?? one(sp.sessionId),
    address: one(sp.address) ?? one(sp.walletAddress),
  };
  const error = one(sp.error);
  return <Verifier params={params} upstreamError={error ?? null} />;
}
