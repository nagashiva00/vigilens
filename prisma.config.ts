import { config } from "dotenv";
import { defineConfig } from "prisma/config";

config({ path: [".env.local", ".env"], quiet: true });

const direct = process.env.DIRECT_URL || process.env.DATABASE_URL_UNPOOLED;
const runtime = process.env.DATABASE_URL;

function databaseTarget(connection: string | undefined) {
  if (!connection) return null;
  try {
    const url = new URL(connection);
    if (url.protocol !== "postgresql:" && url.protocol !== "postgres:") return null;
    const host = url.hostname.replace(/-pooler(?=\.)/, "");
    return { database: `${host}:${url.port || "5432"}${url.pathname}`, pooled: host !== url.hostname };
  } catch {
    return null;
  }
}

if (process.env.VERCEL === "1" && ["preview", "production"].includes(process.env.VERCEL_ENV ?? "")) {
  const migration = databaseTarget(direct);
  const application = databaseTarget(runtime);
  if (!migration || migration.pooled || migration.database !== application?.database) {
    throw new Error("The hosted build requires a direct Neon migration connection to the same database as DATABASE_URL.");
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx prisma/seed.ts" },
  datasource: { url: direct || runtime },
});
