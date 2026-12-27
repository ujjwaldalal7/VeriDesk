import { afterAll, describe, expect, it } from "vitest";

import { api, createEmployee, createTeam, prisma } from "./helpers.js";

afterAll(() => prisma.$disconnect());

const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

const submitExpense = async (token: string, amount: number) => {
  const response = await api(token)
    .post("/expenses")
    .send({ title: "Conference pass", category: "TRAINING", amount, expenseDate: yesterday })
    .expect(201);

  return prisma.approvalRequest.findFirstOrThrow({
    where: { entityId: response.body.data.id },
    include: { steps: { orderBy: { order: "asc" } } }
  });
};

const approve = (token: string, requestId: string) =>
  api(token).post(`/approvals/${requestId}/decision`).send({ decision: "APPROVED" });

describe("approval chain", () => {
  it("needs only the manager for a small expense", async () => {
    const team = await createTeam();
    const request = await submitExpense(team.member.token, 1850);

    expect(request.steps.map((s) => s.approverRole)).toEqual(["MANAGER"]);
    await approve(team.manager.token, request.id).expect(200);

    const claim = await prisma.expenseClaim.findUniqueOrThrow({ where: { id: request.entityId } });
    expect(claim.status).toBe("APPROVED");
  });

  it("sends a large expense to the manager and then HR", async () => {
    const team = await createTeam();
    const request = await submitExpense(team.member.token, 18500);

    expect(request.steps.map((s) => s.approverRole)).toEqual(["MANAGER", "HR_ADMIN"]);

    // HR cannot jump the queue while the manager step is pending.
    await approve(team.hr.token, request.id).expect(403);
    await approve(team.manager.token, request.id).expect(200);
    await approve(team.hr.token, request.id).expect(200);

    const done = await prisma.approvalRequest.findUniqueOrThrow({ where: { id: request.id } });
    expect(done.status).toBe("APPROVED");
  });

  it("never lets someone approve their own request", async () => {
    const team = await createTeam();
    const request = await submitExpense(team.hr.token, 500);

    await approve(team.hr.token, request.id).expect(403);
  });

  it("only lets the assigned manager decide", async () => {
    const team = await createTeam();
    const stranger = await createEmployee(team.tenant.id, { role: "MANAGER" });
    const request = await submitExpense(team.member.token, 500);

    await approve(stranger.token, request.id).expect(403);
  });

  it("escalates to HR when no manager is assigned", async () => {
    const team = await createTeam();
    const loner = await createEmployee(team.tenant.id);
    const request = await submitExpense(loner.token, 500);

    expect(request.steps.map((s) => s.approverRole)).toEqual(["HR_ADMIN"]);
  });

  it("requires a reason to reject", async () => {
    const team = await createTeam();
    const request = await submitExpense(team.member.token, 500);

    await api(team.manager.token)
      .post(`/approvals/${request.id}/decision`)
      .send({ decision: "REJECTED" })
      .expect(400);
  });

  it("records one decision when two people decide at the same moment", async () => {
    const team = await createTeam();

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const loner = await createEmployee(team.tenant.id);
      const request = await submitExpense(loner.token, 500);

      const [first, second] = await Promise.all([
        approve(team.hr.token, request.id),
        api(team.admin.token)
          .post(`/approvals/${request.id}/decision`)
          .send({ decision: "REJECTED", comment: "Duplicate claim" })
      ]);

      const succeeded = [first, second].filter((r) => r.status === 200);
      expect(succeeded).toHaveLength(1);
    }
  });
});
