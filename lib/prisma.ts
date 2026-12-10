import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { databaseEnv } from "@/lib/env";

const state = globalThis as typeof globalThis & { vigilensPrisma?: PrismaClient };

export function getPrisma() {
  state.vigilensPrisma ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString: databaseEnv().DATABASE_URL,
      connectionTimeoutMillis: 5_000,
      query_timeout: 8_000,
      max: 5,
    }),
  });
  return state.vigilensPrisma;
}
