import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../generated/prisma/client";

const databaseUrl = process.env.SEED_DATABASE_URL;
const password = process.env.VIGILENS_SEED_PASSWORD;

if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
  throw new Error("Synthetic seed data is restricted to isolated development and test databases.");
}
if (!databaseUrl || !password || password.length < 12) {
  throw new Error("Set SEED_DATABASE_URL for an isolated database and VIGILENS_SEED_PASSWORD of at least 12 characters.");
}

const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
const accounts = [
  { id: "seed-vigilens-admin", role: "ADMIN", name: "Demo Admin", email: "admin@vigilens.example" },
  { id: "seed-vigilens-member", role: "MEMBER", name: "Demo Member", email: "member@vigilens.example" },
] as const;
const communityId = "seed-vigilens-community";

async function seed(seedPassword: string) {
  const hashed = await hashPassword(seedPassword);
  await db.$transaction(async (tx) => {
    for (const account of accounts) {
      const user = await tx.user.upsert({
        where: { id: account.id },
        create: { id: account.id, name: account.name, email: account.email, emailVerified: true },
        update: {},
      });
      if (user.email !== account.email) throw new Error("Potential collision with an existing user.");
      await tx.account.upsert({
        where: { providerId_accountId: { providerId: "credential", accountId: account.id } },
        create: { id: `${account.id}-credential`, userId: account.id, providerId: "credential", accountId: account.id, password: hashed },
        update: { password: hashed },
      });
    }
    const community = await tx.community.upsert({
      where: { id: communityId },
      create: {
        id: communityId,
        name: "Cedar Court",
        description: "Synthetic community for application checks.",
        typeTag: "Apartment",
        joinMode: "OPEN",
        createdById: accounts[0].id,
      },
      update: {},
    });
    if (community.createdById !== accounts[0].id) throw new Error("Potential collision with an existing community.");
    for (const { id: userId, role } of accounts) {
      await tx.communityMembership.upsert({
        where: { userId_communityId: { userId, communityId } },
        create: { userId, communityId, role },
        update: {},
      });
    }
  }, { maxWait: 10_000, timeout: 30_000 });
}

seed(password).finally(() => db.$disconnect()).catch((error: unknown) => {
  console.error("Synthetic seed failed. Check the isolated database connection and migration state.");
  if (error instanceof Error && "code" in error && typeof error.code === "string") {
    if (/^[A-Z0-9_]{4,50}$/.test(error.code)) console.error(`Database error code: ${error.code}`);
  }
  process.exitCode = 1;
});
