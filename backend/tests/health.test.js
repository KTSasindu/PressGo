import request from "supertest";
import { jest } from "@jest/globals";

const query = jest.fn();
jest.unstable_mockModule("../src/config/prisma.js", () => ({ default: { $queryRaw: query } }));
const { default: app } = await import("../src/server.js");

describe("Health route", () => {
  it("returns the backend status message", async () => {
    const response = await request(app).get("/");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      message: "PressGo Backend Running 🚀",
    });
  });
});

describe("Database readiness", () => {
  it("indicates when a database connection is available", async () => {
    query.mockResolvedValueOnce([1]);
    const res = await request(app).get("/health/ready").expect(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toEqual({ status: "ready" });
  });

  it("returns a retryable status without exposing database errors", async () => {
    query.mockRejectedValueOnce(new Error("internal connection details"));
    const res = await request(app).get("/health/ready").expect(503);
    expect(res.body).toEqual({ status: "unavailable" });
  });
});
