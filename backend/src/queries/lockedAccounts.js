import { Prisma } from "@prisma/client";

// Use the same lock order for account changes, onboarding, bookings and dispatch.
export async function lockAccounts(tx, ...ids) {
  return tx.$queryRaw`SELECT id, role::text AS role, "sessionVersion" FROM "User"
    WHERE id IN (${Prisma.join(ids)}) ORDER BY id FOR UPDATE`;
}
