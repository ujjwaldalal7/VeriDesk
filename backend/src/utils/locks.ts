import type { Prisma } from "../generated/prisma/client.js";

type Tx = Prisma.TransactionClient;

// Row locks for "read, check, then write" sequences. A second request for the
// same row waits here until the first transaction commits, and then reads the
// committed result. NO KEY UPDATE still allows inserting rows that reference it.

export const lockApprovalRequest = (tx: Tx, id: string) =>
  tx.$queryRaw`SELECT 1 FROM "ApprovalRequest" WHERE "id" = ${id} FOR NO KEY UPDATE`;

export const lockEmployee = (tx: Tx, id: string) =>
  tx.$queryRaw`SELECT 1 FROM "Employee" WHERE "id" = ${id} FOR NO KEY UPDATE`;
