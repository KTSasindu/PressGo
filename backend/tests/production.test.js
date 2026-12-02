import { randomBytes } from "node:crypto";
import { spawnSync } from "node:child_process";
import request from "supertest";

// Jest isolates each suite's environment. Only the HTTP policy is exercised here.
process.env.NODE_ENV = "production";
process.env.FRONTEND_URL = "https://web.example.test";
process.env.TRUSTED_PROXY_CIDRS = "127.0.0.1/32, ::1/128";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const { default: app } = await import("../src/server.js");

test("production grants browser access to the configured origin and hides diagnostic routes", async () => {
  const trusted = await request(app).get("/").set("Origin", process.env.FRONTEND_URL).expect(200);
  expect(trusted.headers["access-control-allow-origin"]).toBe(process.env.FRONTEND_URL);
  const other = await request(app).get("/").set("Origin", "https://other.example.test").expect(200);
  expect(other.headers["access-control-allow-origin"]).toBeUndefined();
  await request(app).get("/api/test/protected").expect(404);
});

test("the configured ingress gives independent login limits to distinct clients", async () => {
  const send = address => request(app).post("/api/auth/login").set("X-Forwarded-For", address).send({});
  for (let count = 0; count < 5; count++) await send("192.0.2.1").expect(400);
  const limited = await send("192.0.2.1").expect(429);
  expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  await send("192.0.2.2").expect(400);
});

test.each([
  ["TRUSTED_PROXY_CIDRS", "0.0.0.0/0"],
  ["TRUSTED_PROXY_CIDRS", "not-an-address"],
  ["FRONTEND_URL", "http://web.example.test"],
  ["DATABASE_URL", "invalid-datasource"],
  ["JWT_SECRET", "short"],
  ["NODE_ENV", "prod"],
])("invalid production %s prevents startup", (name, value) => {
  const result = spawnSync(process.execPath, ["--input-type=module", "-e", 'import "./src/config/env.js"'], {
    cwd: new URL("../", import.meta.url), env: { ...process.env, [name]: value }, encoding: "utf8",
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(name);
});
