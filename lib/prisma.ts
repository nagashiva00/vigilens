import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseEnv } from "@/lib/env";

const state = globalThis as typeof globalThis & { vigilensPrisma?: PrismaClient };

export function getPrisma() {
  state.vigilensPrisma ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString: databaseEnv().DATABASE_URL,
      connectionTimeoutMillis: 12_000,
      query_timeout: 12_000,
      max: 8,
    }),
  });
  return state.vigilensPrisma;
}
