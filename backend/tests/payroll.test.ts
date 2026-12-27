import { afterAll, describe, expect, it } from "vitest";

import { api, createEmployee, createOrg, prisma } from "./helpers.js";

afterAll(() => prisma.$disconnect());

// March 2025 has 21 weekdays. Gross pay is 42,000, so one day is worth 2,000.
const MARCH = { month: 3, year: 2025 };

const net = (run: { items: Array<{ employeeId: string; netSalary: string; lopDays: string }> }, id: string) => {
  const item = run.items.find((i) => i.employeeId === id)!;
  return { net: Number(item.netSalary), lopDays: Number(item.lopDays) };
};

const createRun = async (token: string) => {
  const created = await api(token).post("/payroll/runs").send(MARCH).expect(201);
  const run = await prisma.payrollRun.findUniqueOrThrow({
    where: { id: created.body.data.id },
    include: { items: true }
  });
  return JSON.parse(JSON.stringify(run));
};

describe("payroll", () => {
  it("pays in full, and prorates a mid-month joiner", async () => {
    const org = await createOrg();
    const full = await createEmployee(org.tenant.id);
    const joiner = await createEmployee(org.tenant.id, { joiningDate: "2025-03-17" });

    const run = await createRun(org.admin.token);

    expect(net(run, full.employee.id)).toEqual({ net: 41000, lopDays: 0 });
    // Joined on the 17th: 10 working days missed.
    expect(net(run, joiner.employee.id)).toEqual({ net: 21000, lopDays: 10 });
  });

  it("deducts approved unpaid leave", async () => {
    const org = await createOrg();
    const person = await createEmployee(org.tenant.id);
    const unpaid = await prisma.leaveType.create({
      data: { tenantId: org.tenant.id, name: "Loss of Pay", code: "LOP", annualQuota: 0, isPaid: false, isUnlimited: true }
    });
    await prisma.leaveRequest.create({
      data: {
        tenantId: org.tenant.id,
        employeeId: person.employee.id,
        leaveTypeId: unpaid.id,
        startDate: new Date("2025-03-03"),
        endDate: new Date("2025-03-04"),
        days: 2,
        status: "APPROVED"
      }
    });

    const run = await createRun(org.admin.token);

    expect(net(run, person.employee.id)).toEqual({ net: 37000, lopDays: 2 });
  });

  it("issues payslips once, even if finalise is clicked twice", async () => {
    const org = await createOrg();
    const person = await createEmployee(org.tenant.id);
    const run = await createRun(org.admin.token);

    const finalize = () => api(org.admin.token).post(`/payroll/runs/${run.id}/finalize`);
    const results = await Promise.all([finalize(), finalize()]);

    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await prisma.payslip.count({ where: { employeeId: person.employee.id } })).toBe(1);
  });

  it("refuses a second run for the same month and a future month", async () => {
    const org = await createOrg();
    await createEmployee(org.tenant.id);
    await createRun(org.admin.token);

    await api(org.admin.token).post("/payroll/runs").send(MARCH).expect(409);
    await api(org.admin.token)
      .post("/payroll/runs")
      .send({ month: 1, year: new Date().getUTCFullYear() + 1 })
      .expect(400);
  });
});
