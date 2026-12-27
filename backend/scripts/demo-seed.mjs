/**
 * VeriDesk demo data
 * ----------------------------------------------------------------------------
 * Creates a ready-to-demo company ("Acme Technologies") with one login per role
 * plus sample leave, expense, helpdesk, asset and recruitment activity.
 *
 * It talks to the running backend through the public API (so it always matches
 * the real business rules) instead of writing to the database directly.
 *
 *   1. start Postgres, then the backend:   npm run dev
 *   2. in a second terminal:               npm run demo:seed
 *
 * Safe to run more than once: if the company already exists it only reports
 * the logins. It refuses to run against a non-local API unless you pass
 * --force, so it can never accidentally fill a production database.
 */

const API = (process.env.DEMO_API_URL ?? "http://localhost:5000/api/v1").replace(/\/$/, "");
// Override with DEMO_PASSWORD when seeding a public site (the default is only for local use).
const PASSWORD = process.env.DEMO_PASSWORD ?? "Demo@12345";
const DOMAIN = "acme.demo";

const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(`${API}/`);
if (!isLocal && !process.argv.includes("--force")) {
  console.error(`Refusing to seed ${API}: it is not a local address. Pass --force if you really mean it.`);
  process.exit(1);
}

const call = async (method, path, token, body) => {
  const response = await fetch(API + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await response.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: response.status, data };
};

const must = (result, what) => {
  if (result.status >= 400) {
    throw new Error(`${what} failed (${result.status}): ${JSON.stringify(result.data)}`);
  }
  return result.data.data ?? result.data;
};

const login = async (email) => {
  const result = await call("POST", "/auth/login", null, { email, password: PASSWORD });
  return result.status === 200 ? result.data.data.accessToken : null;
};

const isoDay = (offsetDays) => new Date(Date.now() + offsetDays * 864e5).toISOString().slice(0, 10);
const nextWeekday = (from) => {
  let d = from;
  for (;;) {
    const dow = new Date(isoDay(d)).getUTCDay();
    if (dow !== 0 && dow !== 6) return isoDay(d);
    d += 1;
  }
};

const logins = [
  ["Super admin", `admin@${DOMAIN}`, "Owns the workspace: everything, including Users & Access"],
  ["HR admin", `hr@${DOMAIN}`, "Runs people, payroll, assets, recruitment, documents"],
  ["Manager", `manager@${DOMAIN}`, "Approves leave and expenses for their team"],
  ["Employee", `priya@${DOMAIN}`, "Self-service: My Space, leave, expenses, payslips"],
  ["Employee", `rohan@${DOMAIN}`, "Second employee (same manager)"],
  ["Employee", `sneha@${DOMAIN}`, "Third employee (same manager)"]
];

const printLogins = () => {
  console.log(`\nDemo logins (password for all: ${PASSWORD})\n`);
  for (const [role, email, note] of logins) console.log(`  ${role.padEnd(12)} ${email.padEnd(22)} ${note}`);
  console.log("");
};

/* ------------------------------- 1. workspace ------------------------------ */
const register = await call("POST", "/auth/register-tenant", null, {
  organizationName: "Acme Technologies",
  domain: DOMAIN,
  email: `admin@${DOMAIN}`,
  password: PASSWORD,
  firstName: "Aarav",
  lastName: "Mehta"
});

if (register.status === 409) {
  console.log("Acme Technologies already exists, nothing to create.");
  printLogins();
  process.exit(0);
}
must(register, "register workspace");
const admin = await login(`admin@${DOMAIN}`);
console.log("created workspace Acme Technologies");

/* ---------------------------- 2. staff + employees -------------------------- */
const createStaff = async (email, firstName, lastName, role, code, department, designation, joining) =>
  must(
    await call("POST", "/users", admin, {
      email, firstName, lastName, password: PASSWORD, role,
      employeeCode: code, department, designation, joiningDate: joining
    }),
    `create ${email}`
  );

await createStaff(`hr@${DOMAIN}`, "Neha", "Kapoor", "HR_ADMIN", "HR001", "People", "HR Manager", "2024-04-01");
const managerUser = await createStaff(`manager@${DOMAIN}`, "Vikram", "Rao", "MANAGER", "MGR001", "Engineering", "Engineering Manager", "2024-02-01");
console.log("created HR admin and manager");

const people = [
  ["EMP001", "priya", "Priya", "Nair", "Engineering", "Software Engineer", "2025-01-06", 60000],
  ["EMP002", "rohan", "Rohan", "Verma", "Engineering", "QA Engineer", "2025-03-03", 48000],
  ["EMP003", "sneha", "Sneha", "Iyer", "Design", "Product Designer", "2025-06-02", 55000]
];

const employees = {};
for (const [code, handle, first, last, dept, title, joining, basic] of people) {
  const email = `${handle}@${DOMAIN}`;
  const employee = must(
    await call("POST", "/employees", admin, {
      employeeCode: code, email, firstName: first, lastName: last, department: dept,
      designation: title, joiningDate: joining,
      basicSalary: basic, hra: Math.round(basic * 0.4), allowances: 8000, deductions: 2500
    }),
    `create employee ${code}`
  );
  employees[code] = employee;

  // The real onboarding path: HR sends an invite, the employee completes it.
  const invite = must(await call("POST", "/onboarding/invite", admin, { employeeId: employee.id }), `invite ${code}`);
  must(
    await call("POST", `/onboarding/complete/${invite.token}`, null, {
      firstName: first, lastName: last,
      bankAccountNo: `5010${code.slice(-3)}8800221`, bankIfsc: "HDFC0001234", panCard: `ABCDE${code.slice(-3)}1F`,
      password: PASSWORD, confirmPassword: PASSWORD
    }),
    `onboard ${code}`
  );

  must(await call("POST", `/users/${managerUser.id}/assignments`, admin, { employeeId: employee.id }), `assign ${code}`);
}
console.log("created 3 employees, onboarded through invites, assigned to the manager");

/* -------------------------------- 3. activity ------------------------------- */
const priya = await login(`priya@${DOMAIN}`);
const rohan = await login(`rohan@${DOMAIN}`);
const sneha = await login(`sneha@${DOMAIN}`);
const hr = await login(`hr@${DOMAIN}`);

// A pending leave request for the manager to approve.
const leaveTypes = must(await call("GET", "/leave/types", priya), "leave types");
const casual = leaveTypes.find((t) => t.code === "CL") ?? leaveTypes[0];
const leaveDay = nextWeekday(10);
await call("POST", "/leave/requests", priya, {
  leaveTypeId: casual.id, startDate: leaveDay, endDate: leaveDay, halfDay: false, reason: "Family function"
});

// Expense claims: one small (manager only), one large (manager then HR).
await call("POST", "/expenses", rohan, {
  title: "Client visit cab fares", category: "TRAVEL", amount: 1850, expenseDate: isoDay(-3), description: "Airport to client office and back"
});
await call("POST", "/expenses", priya, {
  title: "Conference ticket", category: "OTHER", amount: 18500, expenseDate: isoDay(-5), description: "Bengaluru DevConf"
});

// A helpdesk ticket.
await call("POST", "/helpdesk/tickets", sneha, {
  subject: "Question about my payslip deductions",
  description: "Could someone explain the professional tax line on last month's payslip?",
  category: "PAYROLL", priority: "MEDIUM"
});

// Assets: one handed out, one in stock.
const laptop = must(await call("POST", "/assets", hr, { tag: "LAP-0101", name: "MacBook Pro 14 inch", category: "LAPTOP", serialNumber: "C02ACME0101", purchaseCost: 189000, purchaseDate: "2025-01-02" }), "create laptop");
await call("POST", "/assets", hr, { tag: "MON-0201", name: "Dell 27 inch Monitor", category: "MONITOR", purchaseCost: 24000, purchaseDate: "2025-02-10" });
await call("POST", `/assets/${laptop.id}/assign`, hr, { employeeId: employees.EMP001.id, notes: "Joining kit" });

// Recruitment: one opening with candidates at different stages.
const job = must(await call("POST", "/recruitment/jobs", hr, {
  title: "Senior Backend Engineer", department: "Engineering", location: "Bengaluru", employmentType: "Full-time", openings: 2,
  description: "Own services that power HR workflows."
}), "create job");
for (const [name, email, stage] of [
  ["Ananya Rao", "ananya.rao@example.com", "INTERVIEW"],
  ["Karthik S", "karthik.s@example.com", "SCREENING"],
  ["Meera Joshi", "meera.joshi@example.com", "OFFER"]
]) {
  const candidate = must(await call("POST", "/recruitment/candidates", hr, { jobId: job.id, name, email, source: "LinkedIn" }), `candidate ${name}`);
  await call("POST", `/recruitment/candidates/${candidate.id}/move`, hr, { stage });
}

console.log("created sample leave, expenses, ticket, assets and a hiring pipeline");
printLogins();
console.log("Open http://localhost:5173/login and sign in. Emails sent by the app appear under Administration > Mailbox.");
