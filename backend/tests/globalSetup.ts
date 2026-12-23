import { execSync } from "node:child_process";
import type { TestProject } from "vitest/node";

/** Applies every migration to the empty test database before the suite runs. */
export default function setup(project: TestProject) {
  const url = project.config.env.DATABASE_URL ?? "";
  const database = new URL(url).pathname.slice(1);

  // Safety net: the tests write and delete data.
  if (!database.endsWith("_test")) {
    throw new Error(`Refusing to run tests against "${database}": name must end in _test`);
  }

  execSync("npx prisma migrate deploy", {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: url }
  });
}
