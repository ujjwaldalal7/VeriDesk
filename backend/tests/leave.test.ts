import { afterAll, describe, expect, it } from "vitest";

import { api, createTeam, prisma } from "./helpers.js";

afterAll(() => prisma.$disconnect());

const YEAR = new Date().getUTCFullYear() + 1;

/** Monday and Friday of the nth full week of March next year. */
const week = (n: number) => {
  const monday = new Date(Date.UTC(YEAR, 2, 1));
  while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
  monday.setUTCDate(monday.getUTCDate() + n * 7);
  const friday = new Date(monday);
  friday.setUTCDate(friday.getUTCDate() + 4);
  const iso = (date: Date) => date.toISOString().slice(0, 10);
  return { startDate: iso(monday), endDate: iso(friday) };
};

const setup = async () => {
  const team = await createTeam();
  const types = await api(team.member.token).get("/leave/types").expect(200);
  const casual = types.body.data.find((t: { code: string }) => t.code === "CL");
  const apply = (dates: { startDate: string; endDate: string }) =>
    api(team.member.token)
      .post("/leave/requests")
      .send({ leaveTypeId: casual.id, ...dates });

  const balance = () =>
    prisma.leaveBalance.findUniqueOrThrow({
      where: {
        employeeId_leaveTypeId_year: {
          employeeId: team.member.employee.id,
          leaveTypeId: casual.id,
          year: YEAR
        }
      }
    });

  return { team, apply, balance };
};

describe("leave balance", () => {
  it("holds the days while pending and uses them once approved", async () => {
    const { team, apply, balance } = await setup();
    const response = await apply(week(0)).expect(201);

    expect(Number((await balance()).pending)).toBe(5);

    const request = await prisma.approvalRequest.findFirstOrThrow({
      where: { entityId: response.body.data.id }
    });
    for (const token of [team.manager.token, team.hr.token]) {
      await api(token)
        .post(`/approvals/${request.id}/decision`)
        .send({ decision: "APPROVED" })
        .expect(200);
    }

    const after = await balance();
    expect(Number(after.used)).toBe(5);
    expect(Number(after.pending)).toBe(0);
  });

  it("cannot be overdrawn by requests sent at the same moment", async () => {
    const { apply, balance } = await setup();
    // Creates the year's balance rows before the race starts.
    await apply(week(0)).expect(201);

    // 12 days allowed, 5 already held: only one more week fits.
    const results = await Promise.all([1, 2, 3, 4].map((n) => apply(week(n))));

    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const after = await balance();
    expect(Number(after.pending)).toBeLessThanOrEqual(Number(after.allocated));
  });

  it("accepts only one of two identical requests sent together", async () => {
    const { apply } = await setup();
    await apply(week(0)).expect(201);

    const results = await Promise.all([apply(week(1)), apply(week(1))]);

    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
  });
});
