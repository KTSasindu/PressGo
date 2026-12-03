import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomBytes } from "node:crypto";
import { promisify } from "node:util";
import bcrypt from "bcryptjs";

const database = process.env.PRESSGO_TEST_DATABASE_URL;
if (process.env.NODE_ENV !== "test" || !database || !new URL(database).pathname.endsWith("_test")) {
  throw new Error("Supply a disposable PRESSGO_TEST_DATABASE_URL ending in _test and NODE_ENV=test");
}
process.env.DATABASE_URL = database;
const { default: prisma } = await import("../src/config/prisma.js");
const password = randomBytes(24).toString("hex") + "Aa1";
const run = email => promisify(execFile)(process.execPath, ["scripts/bootstrap-admin.mjs"], {
  cwd: new URL("../", import.meta.url),
  env: { ...process.env, PRESSGO_ADMIN_NAME: "Test Administrator", PRESSGO_ADMIN_EMAIL: email, PRESSGO_ADMIN_PASSWORD: password },
});

try {
  assert.equal(await prisma.user.count(), 0, "Use an empty disposable database");
  const email = "existing@example.test";
  await prisma.user.create({ data: { name: "Existing customer", role: "CUSTOMER", email, password: await bcrypt.hash(password, 10) } });
  await assert.rejects(run(email), error => error.code === 1 && error.stderr.includes("existing account"));
  assert.equal((await prisma.user.findUnique({ where: { email } })).role, "CUSTOMER");

  const calls = await Promise.all([run("first@example.test"), run("second@example.test")]);
  assert.equal(calls.filter(r => r.stdout.includes("First administrator created")).length, 1);
  const [admin] = await prisma.user.findMany({ where: { role: "ADMIN" } });
  assert.equal(await prisma.user.count({ where: { role: "ADMIN" } }), 1);
  assert(await bcrypt.compare(password, admin.password));
  assert((await run("another@example.test")).stdout.includes("already exists"));
  assert.equal(await prisma.user.count(), 2);
  console.log("First-admin setup, existing-email protection and concurrent reruns passed.");
} finally {
  await prisma.$disconnect();
}
