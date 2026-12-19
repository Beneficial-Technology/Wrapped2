import { defineConfig } from "prisma/config";

// DATABASE_URL is optional: without it the app uses a local JSON store (see src/lib/store).
// A placeholder keeps `prisma generate` working in CI and fresh clones.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: {
    url: process.env.DATABASE_URL ?? "postgresql://placeholder:placeholder@localhost:5432/wrapped2",
  },
});
