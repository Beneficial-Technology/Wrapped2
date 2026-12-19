import "server-only";
import { z } from "zod";
import { isProd } from "./env";

/**
 * Server-side Proofable verification.
 *
 * Hosted Verify (intent=login) returns the person to /auth/callback with a proof id (qHash).
 * We never trust that id on its own:
 *   1. GET /api/v1/proofs/{qHash}   -> resolve the proof and the account it belongs to
 *   2. GET /api/v1/proofs/check     -> confirm that account currently holds that proof
 * Both calls use PROOFABLE_PROFILE_KEY as a Bearer token. The key never reaches the browser.
 */

const API = (process.env.PROOFABLE_API_URL ?? "https://api.proofable.me").replace(/\/+$/, "");

export const CallbackParams = z
  .object({
    qHash: z.string().trim().min(8).max(256).optional(),
    proofId: z.string().trim().min(8).max(256).optional(),
    session: z.string().trim().max(512).optional(),
    address: z.string().trim().max(256).optional(),
  })
  .refine((v) => v.qHash || v.proofId, { message: "qHash or proofId is required" });
export type CallbackParams = z.infer<typeof CallbackParams>;

const Envelope = z.object({
  success: z.boolean().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  error: z.object({ message: z.string().optional() }).passthrough().optional(),
}).passthrough();

export type VerifyResult =
  | { ok: true; qHash: string; address: string | null; handle: string | null; bypass?: boolean }
  | { ok: false; status: number; error: string };

function pickString(obj: Record<string, unknown> | undefined, keys: string[]): string | null {
  if (!obj) return null;
  for (const k of keys) {
    const v = obj[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (v && typeof v === "object") {
      const nested = pickString(v as Record<string, unknown>, keys);
      if (nested) return nested;
    }
  }
  return null;
}

async function call(pathAndQuery: string, key: string) {
  const res = await fetch(`${API}${pathAndQuery}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const json = Envelope.safeParse(await res.json().catch(() => ({})));
  return { status: res.status, body: json.success ? json.data : {} };
}

export async function verifyProofableLogin(params: CallbackParams): Promise<VerifyResult> {
  const qHash = (params.qHash ?? params.proofId)!;
  const key = process.env.PROOFABLE_PROFILE_KEY;

  if (!key) {
    if (!isProd && process.env.PROOFABLE_DEV_BYPASS === "1") {
      return { ok: true, qHash, address: params.address ?? null, handle: null, bypass: true };
    }
    return { ok: false, status: 503, error: "Proofable is not configured on this server." };
  }

  try {
    // 1. Resolve the proof.
    const proof = await call(`/api/v1/proofs/${encodeURIComponent(qHash)}`, key);
    if (proof.status === 404) return { ok: false, status: 401, error: "Proof not found." };
    if (proof.status >= 400 || proof.body.success === false) {
      return { ok: false, status: 502, error: proof.body.error?.message ?? `Proofable returned ${proof.status}.` };
    }
    const data = proof.body.data;
    const status = pickString(data, ["status", "state"]);
    if (status && /revoked|expired|invalid/i.test(status)) {
      return { ok: false, status: 401, error: `Proof is ${status}.` };
    }
    const address =
      pickString(data, ["walletAddress", "accountId", "address", "subject", "owner"]) ?? params.address ?? null;
    const handle = pickString(data, ["handle", "username", "displayName"]);
    if (!address) return { ok: false, status: 401, error: "Proof has no subject account." };

    // 2. Confirm the account currently holds this proof.
    const qs = new URLSearchParams({ address, includeQHashes: "true" });
    const check = await call(`/api/v1/proofs/check?${qs}`, key);
    if (check.status >= 400 || check.body.success === false) {
      return { ok: false, status: 401, error: check.body.error?.message ?? "Proof check failed." };
    }
    const cd = check.body.data ?? {};
    const matched = Array.isArray(cd.matchedQHashes) ? (cd.matchedQHashes as unknown[]) : [];
    const holds = matched.some((h) => h === qHash) || (matched.length === 0 && cd.eligible === true);
    if (!holds) return { ok: false, status: 401, error: "Proof does not belong to this account." };

    return { ok: true, qHash, address, handle };
  } catch (e) {
    return { ok: false, status: 502, error: e instanceof Error ? e.message : "Proofable unreachable." };
  }
}
