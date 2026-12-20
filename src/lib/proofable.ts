import "server-only";
import { getHostedCheckoutUrl, ProofableClient, ProofableSignIn } from "@proofable/sdk";
import { z } from "zod";
import { sign, unsign } from "./crypto";
import { isProd, siteUrl } from "./env";

/**
 * Sign in with Proofable: OAuth 2.0 authorization code + PKCE via @proofable/sdk's ProofableSignIn.
 *
 *   /api/auth/start    -> start(): PKCE verifier + state kept in a signed httpOnly cookie, redirect to Proofable
 *   /auth/callback     -> Proofable returns ?code&state; the page POSTs them to /api/auth/verify
 *   /api/auth/verify   -> finish() exchanges the code server-side, me() resolves the person,
 *                         then GET /api/v1/proofs/check attaches their latest proof hash to the Super Card.
 *
 * Nothing in the callback URL is trusted on its own. Identity comes only from the token exchange.
 * PROOFABLE_PROFILE_KEY (npk_) is used server-side only, as a fallback for the proof lookup.
 */

const API = (process.env.PROOFABLE_API_URL ?? "https://api.proofable.me").replace(/\/+$/, "");
export const PKCE_COOKIE = "w2_pf";
const DEV_CODE = "dev-bypass";

export const devBypass = () => !isProd && process.env.PROOFABLE_DEV_BYPASS === "1";
const redirectUri = () => `${siteUrl()}/auth/callback`;

/** Client id: PROOFABLE_CLIENT_ID if set, otherwise registered once per server process. */
const g = globalThis as unknown as { __w2pfClient?: Promise<string> };
async function clientId(): Promise<string> {
  if (process.env.PROOFABLE_CLIENT_ID) return process.env.PROOFABLE_CLIENT_ID;
  g.__w2pfClient ??= (async () => {
    const id = await new ProofableSignIn({ redirectUri: redirectUri() }).register();
    console.info(`[proofable] Registered OAuth client ${id} for ${redirectUri()}. Set PROOFABLE_CLIENT_ID=${id} to reuse it.`);
    return id;
  })().catch((e) => {
    g.__w2pfClient = undefined;
    throw e;
  });
  return g.__w2pfClient;
}

export type StartResult = { ok: true; url: string; cookie: string } | { ok: false; error: string };

export async function startSignIn(): Promise<StartResult> {
  if (devBypass()) {
    return { ok: true, url: `${redirectUri()}?code=${DEV_CODE}&state=dev`, cookie: sign(JSON.stringify({ state: "dev", verifier: "dev", clientId: "dev" })) };
  }
  if (!redirectUri().startsWith("https://")) {
    return { ok: false, error: "https_required" };
  }
  const signIn = new ProofableSignIn({ redirectUri: redirectUri(), clientId: await clientId() });
  const started = await signIn.start();
  const cookie = sign(JSON.stringify({ state: started.state, verifier: started.verifier, clientId: started.clientId }));
  return { ok: true, url: started.url, cookie };
}

export const CallbackParams = z.object({
  code: z.string().trim().min(1).max(512),
  state: z.string().trim().min(1).max(256),
  iss: z.string().trim().max(256).optional(),
});
export type CallbackParams = z.infer<typeof CallbackParams>;

const Pending = z.object({ state: z.string(), verifier: z.string(), clientId: z.string() });

export type VerifyResult =
  | { ok: true; address: string; handle: string | null; qHash: string | null; bypass?: boolean }
  | { ok: false; status: number; error: string };

export async function finishSignIn(params: CallbackParams, pendingCookie: string | undefined): Promise<VerifyResult> {
  const raw = pendingCookie ? unsign(pendingCookie) : null;
  const pending = raw ? Pending.safeParse(JSON.parse(raw)) : null;
  if (!pending?.success) return { ok: false, status: 400, error: "Your sign-in session expired. Start again." };
  if (pending.data.state !== params.state) return { ok: false, status: 400, error: "Sign-in state mismatch. Start again." };

  if (params.code === DEV_CODE) {
    if (!devBypass()) return { ok: false, status: 400, error: "Dev bypass is disabled." };
    return { ok: true, address: "0x000000000000000000000000000000000000dev0", handle: "dev-pilot", qHash: null, bypass: true };
  }

  try {
    const signIn = new ProofableSignIn({ redirectUri: redirectUri(), clientId: pending.data.clientId });
    const tokens = await signIn.finish({
      code: params.code,
      verifier: pending.data.verifier,
      state: params.state,
      expectedState: pending.data.state,
      iss: params.iss,
    });
    const me = await new ProofableClient({ apiKey: tokens.accessToken }).me();
    const address = (typeof me.primaryAccount === "string" && me.primaryAccount) || (typeof me.address === "string" && me.address) || null;
    if (!me.authenticated || !address) return { ok: false, status: 401, error: "Proofable did not confirm who you are." };
    const handle = typeof me.handle === "string" && me.handle ? me.handle : null;
    const qHash = await latestProofHash(address, tokens.accessToken);
    return { ok: true, address: address.toLowerCase(), handle, qHash };
  } catch (e) {
    return { ok: false, status: 401, error: e instanceof Error ? e.message : "Proofable sign-in failed." };
  }
}

/** Latest proof hash held by the account, via GET /api/v1/proofs/check. Best effort: null if none or unavailable. */
async function latestProofHash(address: string, userToken: string): Promise<string | null> {
  const qs = new URLSearchParams({ address, includeQHashes: "true", includePrivate: "true", limit: "1" });
  const keys = [userToken, process.env.PROOFABLE_PROFILE_KEY].filter(Boolean) as string[];
  for (const key of keys) {
    try {
      const res = await fetch(`${API}/api/v1/proofs/check?${qs}`, {
        headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) continue;
      const json = (await res.json()) as { data?: { matchedQHashes?: unknown[] } };
      const first = json.data?.matchedQHashes?.find((h): h is string => typeof h === "string" && h.length > 8);
      if (first) return first;
    } catch {
      /* try next credential */
    }
  }
  return null;
}

/* ----------------------- GitHub ownership via Proofable ----------------------- */

function findString(obj: unknown, keys: string[], depth = 0): string | null {
  if (!obj || typeof obj !== "object" || depth > 5) return null;
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (keys.includes(k) && typeof v === "string" && v.trim()) return v.trim();
  }
  for (const v of Object.values(obj as Record<string, unknown>)) {
    const hit = findString(v, keys, depth + 1);
    if (hit) return hit;
  }
  return null;
}

export type SocialProof = { ok: true; login: string } | { ok: false; status: number; error: string };

/**
 * Reads an ownership-social proof and returns the GitHub login it proves. The proof must belong to
 * the signed-in Proofable account, so a qHash copied from someone else is rejected.
 */
export async function resolveGithubOwnership(qHash: string, expectedAddress: string | null): Promise<SocialProof> {
  if (!/^0x[0-9a-fA-F]{16,128}$/.test(qHash)) return { ok: false, status: 400, error: "That proof id is malformed." };
  const key = process.env.PROOFABLE_PROFILE_KEY;
  if (!key) return { ok: false, status: 503, error: "PROOFABLE_PROFILE_KEY is not set, so the proof can't be read." };
  const res = await fetch(`${API}/api/v1/proofs/${encodeURIComponent(qHash)}`, {
    headers: { Authorization: `Bearer ${key}`, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { success?: boolean; data?: unknown; error?: { message?: string } };
  if (!res.ok || json.success === false || !json.data) {
    return { ok: false, status: 502, error: json.error?.message ?? `Proofable returned ${res.status} for that proof.` };
  }
  const owner = findString(json.data, ["walletAddress", "accountId", "address", "subject", "owner"]);
  if (expectedAddress && owner && owner.toLowerCase() !== expectedAddress.toLowerCase()) {
    return { ok: false, status: 403, error: "That proof belongs to a different Proofable account." };
  }
  const provider = findString(json.data, ["provider", "oauthProvider", "platform"]);
  if (provider && !/github/i.test(provider)) return { ok: false, status: 400, error: `That proof is for ${provider}, not GitHub.` };
  const login =
    findString(json.data, ["login", "username", "handle", "screenName", "userName"]) ??
    findString(json.data, ["profileUrl", "url"])?.match(/github\.com\/([A-Za-z0-9-]+)/i)?.[1] ??
    null;
  if (!login) return { ok: false, status: 422, error: "Proofable verified the account but didn't include a GitHub username." };
  return { ok: true, login: login.replace(/^@/, "") };
}

export function githubOwnershipUrl(returnUrl: string): string {
  return getHostedCheckoutUrl({ verifiers: ["ownership-social"], oauthProvider: "github", returnUrl });
}
