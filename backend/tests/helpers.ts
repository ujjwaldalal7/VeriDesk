import { randomUUID } from "node:crypto";
import request from "supertest";

import { app } from "../src/app.js";
import { prisma } from "../src/lib/prisma.js";
import type { Role } from "../src/generated/prisma/client.js";
import { signAccessToken } from "../src/utils/jwt.js";

export { app, prisma };

const unique = () => randomUUID().slice(0, 8);

export const api = (token?: string) => {
  const agent = request(app);
  const withAuth = (test: request.Test) =>
    token ? test.set("Authorization", `Bearer ${token}`) : test;

  return {
    get: (path: string) => withAuth(agent.get(`/api/v1${path}`)),
    post: (path: string) => withAuth(agent.post(`/api/v1${path}`)),
    patch: (path: string) => withAuth(agent.patch(`/api/v1${path}`)),
    put: (path: string) => withAuth(agent.put(`/api/v1${path}`)),
    delete: (path: string) => withAuth(agent.delete(`/api/v1${path}`))
  };
};

/** A user with a signed token. Passwords are irrelevant: tests never log in. */
export const createActor = async (tenantId: string, role: Role) => {
  const user = await prisma.user.create({
    data: {
      tenantId,
      email: `${role.toLowerCase()}-${unique()}@example.test`,
      passwordHash: "not-used-by-tests",
      role
    }
  });

  const token = signAccessToken({
    userId: user.id,
    tenantId,
    role,
    email: user.email,
    tokenVersion: user.tokenVersion
  });

  return { user, token };
};

/** A fresh organisation with its own super admin. */
export const createOrg = async () => {
  const id = unique();
  const tenant = await prisma.tenant.create({
    data: { name: `Org ${id}`, domain: `org-${id}.test`, footerAddress: "" }
  });
  const admin = await createActor(tenant.id, "SUPER_ADMIN");
  return { tenant, admin };
};

export const createEmployee = async (
  tenantId: string,
  options: {
    role?: Role;
    joiningDate?: string;
    basicSalary?: number;
    hra?: number;
    allowances?: number;
    deductions?: number;
    managerId?: string;
  } = {}
) => {
  const actor = await createActor(tenantId, options.role ?? "EMPLOYEE");
  const employee = await prisma.employee.create({
    data: {
      tenantId,
      userId: actor.user.id,
      employeeCode: `E-${unique()}`,
      email: actor.user.email,
      firstName: "Test",
      lastName: `Person ${unique()}`,
      department: "IT",
      designation: "Engineer",
      joiningDate: new Date(options.joiningDate ?? "2024-01-01"),
      basicSalary: options.basicSalary ?? 30000,
      hra: options.hra ?? 9000,
      allowances: options.allowances ?? 3000,
      deductions: options.deductions ?? 1000,
      status: "ACTIVE"
    }
  });

  if (options.managerId) {
    await prisma.managerAssignment.create({
      data: { managerId: options.managerId, employeeId: employee.id }
    });
  }

  return { ...actor, employee };
};

/** Organisation with HR, a manager and one employee reporting to that manager. */
export const createTeam = async () => {
  const org = await createOrg();
  const hr = await createEmployee(org.tenant.id, { role: "HR_ADMIN" });
  const manager = await createEmployee(org.tenant.id, { role: "MANAGER" });
  const member = await createEmployee(org.tenant.id, { managerId: manager.user.id });
  return { ...org, hr, manager, member };
};
