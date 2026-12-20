import "server-only";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { AnyPlatformData, ConnectionMode, PlatformId, WrapSnapshot } from "./types";

/**
 * Persistence. Uses Prisma + PostgreSQL when DATABASE_URL is set; otherwise a JSON file
 * (.data/wrapped2.json locally, os.tmpdir() on serverless) so `npm run dev` works with zero setup.
 */

export interface UserRecord {
  id: string;
  handle: string | null;
  isDemo: boolean;
  proofQHash: string | null;
  proofAddress: string | null;
  verifiedAt: string | null;
}

export interface ConnectionRecord {
  platform: PlatformId;
  mode: ConnectionMode;
  accessTokenEnc: string | null;
  refreshTokenEnc: string | null;
  expiresAt: string | null;
  data: AnyPlatformData;
  updatedAt: string;
}

export interface WrapRecord {
  slug: string;
  userId: string;
  year: number;
  data: WrapSnapshot;
  createdAt: string;
}

export interface Store {
  getUser(id: string): Promise<UserRecord | null>;
  createDemoUser(): Promise<UserRecord>;
  upsertVerifiedUser(input: { address: string; qHash: string | null; handle: string | null }): Promise<UserRecord>;
  listConnections(userId: string): Promise<ConnectionRecord[]>;
  getConnection(userId: string, platform: PlatformId): Promise<ConnectionRecord | null>;
  upsertConnection(userId: string, c: Omit<ConnectionRecord, "updatedAt">): Promise<void>;
  deleteConnection(userId: string, platform: PlatformId): Promise<void>;
  createWrap(w: Omit<WrapRecord, "createdAt">): Promise<WrapRecord>;
  getWrap(slug: string): Promise<WrapRecord | null>;
  latestWrap(userId: string): Promise<WrapRecord | null>;
}

/* ------------------------------- JSON fallback ------------------------------ */

interface JsonDb {
  users: UserRecord[];
  connections: (ConnectionRecord & { userId: string })[];
  wraps: WrapRecord[];
}

function jsonPath() {
  if (process.env.LOCAL_DB_PATH) return process.env.LOCAL_DB_PATH;
  const dir = process.env.VERCEL ? os.tmpdir() : path.join(process.cwd(), ".data");
  return path.join(dir, "wrapped2.json");
}

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readDb(): Promise<JsonDb> {
  try {
    return JSON.parse(await fs.readFile(/*turbopackIgnore: true*/ jsonPath(), "utf8")) as JsonDb;
  } catch {
    return { users: [], connections: [], wraps: [] };
  }
}

async function writeDb(db: JsonDb) {
  const file = jsonPath();
  await fs.mkdir(/*turbopackIgnore: true*/ path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(/*turbopackIgnore: true*/ tmp, JSON.stringify(db));
  await fs.rename(/*turbopackIgnore: true*/ tmp, file);
}

const now = () => new Date().toISOString();

const jsonStore: Store = {
  async getUser(id) {
    return (await readDb()).users.find((u) => u.id === id) ?? null;
  },
  createDemoUser: () =>
    serial(async () => {
      const db = await readDb();
      const user: UserRecord = { id: randomUUID(), handle: null, isDemo: true, proofQHash: null, proofAddress: null, verifiedAt: null };
      db.users.push(user);
      await writeDb(db);
      return user;
    }),
  upsertVerifiedUser: ({ qHash, address, handle }) =>
    serial(async () => {
      const db = await readDb();
      let user = db.users.find((u) => u.proofAddress === address);
      if (user) {
        Object.assign(user, { proofQHash: qHash ?? user.proofQHash, proofAddress: address, handle: handle ?? user.handle, verifiedAt: now(), isDemo: false });
      } else {
        user = { id: randomUUID(), handle, isDemo: false, proofQHash: qHash, proofAddress: address, verifiedAt: now() };
        db.users.push(user);
      }
      await writeDb(db);
      return user;
    }),
  async listConnections(userId) {
    return (await readDb()).connections.filter((c) => c.userId === userId);
  },
  async getConnection(userId, platform) {
    return (await readDb()).connections.find((c) => c.userId === userId && c.platform === platform) ?? null;
  },
  upsertConnection: (userId, c) =>
    serial(async () => {
      const db = await readDb();
      db.connections = db.connections.filter((x) => !(x.userId === userId && x.platform === c.platform));
      db.connections.push({ ...c, userId, updatedAt: now() });
      await writeDb(db);
    }),
  deleteConnection: (userId, platform) =>
    serial(async () => {
      const db = await readDb();
      db.connections = db.connections.filter((x) => !(x.userId === userId && x.platform === platform));
      await writeDb(db);
    }),
  createWrap: (w) =>
    serial(async () => {
      const db = await readDb();
      const rec = { ...w, createdAt: now() };
      db.wraps.push(rec);
      await writeDb(db);
      return rec;
    }),
  async getWrap(slug) {
    return (await readDb()).wraps.find((w) => w.slug === slug) ?? null;
  },
  async latestWrap(userId) {
    const mine = (await readDb()).wraps.filter((w) => w.userId === userId);
    return mine.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  },
};

/* --------------------------------- Prisma ---------------------------------- */

type Prisma = InstanceType<typeof import("@/generated/prisma/client").PrismaClient>;
const g = globalThis as unknown as { __w2prisma?: Promise<Prisma> };

function prisma(): Promise<Prisma> {
  g.__w2prisma ??= (async () => {
    const [{ PrismaClient }, { PrismaPg }] = await Promise.all([
      import("@/generated/prisma/client"),
      import("@prisma/adapter-pg"),
    ]);
    return new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
  })();
  return g.__w2prisma;
}

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);
type DbUser = { id: string; handle: string | null; isDemo: boolean; proofQHash: string | null; proofAddress: string | null; verifiedAt: Date | null };
const toUser = (u: DbUser): UserRecord => ({ ...u, verifiedAt: iso(u.verifiedAt) });
type DbConn = { platform: string; mode: string; accessTokenEnc: string | null; refreshTokenEnc: string | null; expiresAt: Date | null; data: unknown; updatedAt: Date };
const toConn = (c: DbConn): ConnectionRecord => ({
  platform: c.platform as PlatformId,
  mode: c.mode as ConnectionMode,
  accessTokenEnc: c.accessTokenEnc,
  refreshTokenEnc: c.refreshTokenEnc,
  expiresAt: iso(c.expiresAt),
  data: c.data as AnyPlatformData,
  updatedAt: c.updatedAt.toISOString(),
});
type DbWrap = { slug: string; userId: string; year: number; data: unknown; createdAt: Date };
const toWrap = (w: DbWrap): WrapRecord => ({ ...w, data: w.data as WrapSnapshot, createdAt: w.createdAt.toISOString() });

const prismaStore: Store = {
  async getUser(id) {
    const u = await (await prisma()).user.findUnique({ where: { id } });
    return u ? toUser(u) : null;
  },
  async createDemoUser() {
    return toUser(await (await prisma()).user.create({ data: { isDemo: true } }));
  },
  async upsertVerifiedUser({ qHash, address, handle }) {
    const db = await prisma();
    const existing = await db.user.findUnique({ where: { proofAddress: address } });
    // A proof hash is unique per user; drop it from any stale owner before attaching.
    if (qHash) await db.user.updateMany({ where: { proofQHash: qHash, NOT: { proofAddress: address } }, data: { proofQHash: null } });
    const data = { proofQHash: qHash ?? existing?.proofQHash ?? null, proofAddress: address, handle: handle ?? existing?.handle ?? null, verifiedAt: new Date(), isDemo: false };
    const u = existing ? await db.user.update({ where: { id: existing.id }, data }) : await db.user.create({ data });
    return toUser(u);
  },
  async listConnections(userId) {
    return (await (await prisma()).connection.findMany({ where: { userId } })).map(toConn);
  },
  async getConnection(userId, platform) {
    const c = await (await prisma()).connection.findUnique({ where: { userId_platform: { userId, platform } } });
    return c ? toConn(c) : null;
  },
  async upsertConnection(userId, c) {
    const data = {
      mode: c.mode,
      accessTokenEnc: c.accessTokenEnc,
      refreshTokenEnc: c.refreshTokenEnc,
      expiresAt: c.expiresAt ? new Date(c.expiresAt) : null,
      data: c.data as object,
    };
    await (await prisma()).connection.upsert({
      where: { userId_platform: { userId, platform: c.platform } },
      create: { userId, platform: c.platform, ...data },
      update: data,
    });
  },
  async deleteConnection(userId, platform) {
    await (await prisma()).connection.deleteMany({ where: { userId, platform } });
  },
  async createWrap(w) {
    const rec = await (await prisma()).wrap.create({
      data: { slug: w.slug, userId: w.userId, year: w.year, data: w.data as object, proofQHash: w.data.proof.qHash },
    });
    return toWrap(rec);
  },
  async getWrap(slug) {
    const w = await (await prisma()).wrap.findUnique({ where: { slug } });
    return w ? toWrap(w) : null;
  },
  async latestWrap(userId) {
    const w = await (await prisma()).wrap.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });
    return w ? toWrap(w) : null;
  },
};

export const store: Store = process.env.DATABASE_URL ? prismaStore : jsonStore;
export const storeKind = process.env.DATABASE_URL ? "postgres" : "local-json";
