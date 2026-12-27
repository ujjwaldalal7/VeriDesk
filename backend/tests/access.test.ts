import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { api, createTeam, prisma } from "./helpers.js";

type Team = Awaited<ReturnType<typeof createTeam>>;

let acme: Team;
let other: Team;

beforeAll(async () => {
  [acme, other] = await Promise.all([createTeam(), createTeam()]);
});

afterAll(() => prisma.$disconnect());

describe("authentication", () => {
  it("rejects a request with no token", async () => {
    await api().get("/employees").expect(401);
  });

  it("rejects a token after the session is revoked", async () => {
    const team = await createTeam();
    await api(team.hr.token).get("/employees").expect(200);

    await prisma.user.update({
      where: { id: team.hr.user.id },
      data: { tokenVersion: { increment: 1 } }
    });

    await api(team.hr.token).get("/employees").expect(401);
  });
});

describe("tenant isolation", () => {
  it("does not show another company's employee", async () => {
    await api(acme.admin.token).get(`/employees/${acme.member.employee.id}`).expect(200);
    await api(other.admin.token).get(`/employees/${acme.member.employee.id}`).expect(404);
  });

  it("lists only the caller's own employees", async () => {
    const response = await api(other.admin.token).get("/employees?limit=100").expect(200);
    const body = JSON.stringify(response.body);

    expect(body).toContain(other.member.employee.employeeCode);
    expect(body).not.toContain(acme.member.employee.employeeCode);
  });
});

describe("role based access", () => {
  it("keeps payroll away from managers and employees", async () => {
    await api(acme.member.token).get("/payroll/runs").expect(403);
    await api(acme.manager.token).get("/payroll/runs").expect(403);
    await api(acme.hr.token).get("/payroll/runs").expect(200);
  });

  it("lets only the super admin manage users", async () => {
    await api(acme.hr.token).get("/users").expect(403);
    await api(acme.admin.token).get("/users").expect(200);
  });
});
