// Local load test against the Docker stack, using the same database as it:
//   DATABASE_URL=postgresql://...@localhost:5432/... node scripts/load-test.mjs
// Registers a throwaway organisation, adds 2,000 employees and measures.
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";

const { Client } = createRequire(import.meta.url)("pg");

const BASE = process.env.BASE_URL ?? "http://localhost:8080";
const DATABASE_URL = process.env.DATABASE_URL ?? "";
const CONCURRENCY = 25;
const SECONDS = 8;

if (!DATABASE_URL) throw new Error("Set DATABASE_URL.");
if ([BASE, DATABASE_URL].some((url) => !["localhost", "127.0.0.1"].includes(new URL(url).hostname))) {
  throw new Error("This script writes data, so it only runs against localhost.");
}

const id = randomBytes(4).toString("hex");
const registered = await fetch(`${BASE}/api/v1/auth/register-tenant`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({
    organizationName: `Load ${id}`,
    domain: `load-${id}.test`,
    email: `load-${id}@example.test`,
    password: randomBytes(16).toString("hex"),
    firstName: "Load",
    lastName: "Test"
  })
});
if (!registered.ok) throw new Error(`Register failed: ${registered.status}`);
const { accessToken, tenant } = (await registered.json()).data;

const sql = `INSERT INTO "Employee" ("id","tenantId","employeeCode","firstName","lastName","department","designation","joiningDate","status","updatedAt")
SELECT gen_random_uuid()::text, '${tenant.id}', 'L-' || n, 'Person', 'Number ' || n,
  (ARRAY['IT','HR','Finance','Sales','Marketing'])[1 + n % 5], 'Engineer', DATE '2024-01-01', 'ACTIVE', now()
FROM generate_series(1, 2000) n;`;
const db = new Client({ connectionString: DATABASE_URL });
await db.connect();
await db.query(sql);
await db.end();

const measure = async (path) => {
  const times = [];
  let errors = 0;
  let bytes = 0;
  const end = Date.now() + SECONDS * 1000;

  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (Date.now() < end) {
        const start = performance.now();
        const response = await fetch(`${BASE}/api/v1${path}`, {
          headers: { authorization: `Bearer ${accessToken}` }
        });
        bytes = (await response.arrayBuffer()).byteLength;
        if (response.ok) times.push(performance.now() - start);
        else errors += 1;
      }
    })
  );

  times.sort((a, b) => a - b);
  const at = (q) => Math.round(times[Math.floor(times.length * q)] ?? 0);
  console.log(
    `${path.padEnd(34)} ${String(Math.round(times.length / SECONDS)).padStart(5)} req/s  ` +
      `p50 ${String(at(0.5)).padStart(4)} ms  p95 ${String(at(0.95)).padStart(4)} ms  ` +
      `errors ${errors}  ${Math.round(bytes / 1024)} KB`
  );
};

for (const path of (process.env.PATHS ?? "/employees?limit=20,/employees?search=Number%2019,/dashboard,/org-chart").split(",")) {
  await measure(path);
}
