import type { ExpenseStatus, Prisma } from "../generated/prisma/client.js";
import { registerApprovalHandler } from "./approval.service.js";

type Tx = Prisma.TransactionClient;

const settle = async (
  tx: Tx,
  id: string,
  status: Extract<ExpenseStatus, "APPROVED" | "REJECTED" | "CANCELLED">
) => {
  // Only a claim still waiting on approval can change state this way.
  await tx.expenseClaim.updateMany({
    where: { id, status: "PENDING" },
    data: { status }
  });
};

registerApprovalHandler("EXPENSE", {
  onApproved: (tx, id) => settle(tx, id, "APPROVED"),
  onRejected: (tx, id) => settle(tx, id, "REJECTED"),
  onCancelled: (tx, id) => settle(tx, id, "CANCELLED")
});
