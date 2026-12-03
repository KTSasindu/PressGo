import { jest } from "@jest/globals";
import request from "supertest";
import { createAuthToken } from "./helpers/auth.js";
import { createMockPrisma } from "./helpers/mockPrisma.js";

const mockPrisma = createMockPrisma();

jest.unstable_mockModule("../src/config/prisma.js", () => ({
  default: mockPrisma,
}));

const { default: app } = await import("../src/server.js");

const admin = () => `Bearer ${createAuthToken({ id: 1, role: "ADMIN" })}`;

beforeEach(() => {
  jest.clearAllMocks();
  mockPrisma.user.findMany.mockResolvedValue([]);
  mockPrisma.order.findMany.mockResolvedValue([]);
  mockPrisma.payment.findMany.mockResolvedValue([]);
});

describe("Admin list filters", () => {
  it("filters users by role", async () => {
    const response = await request(app).get("/api/admin/users?role=DRIVER").set("Authorization", admin());
    expect(response.status).toBe(200);
    expect(mockPrisma.user.findMany.mock.calls[0][0].where).toEqual({ role: "DRIVER" });
  });

  it("keeps returning every user without a role filter", async () => {
    await request(app).get("/api/admin/users").set("Authorization", admin()).expect(200);
    expect(mockPrisma.user.findMany.mock.calls[0][0].where).toBeUndefined();
  });

  it("rejects an unknown role filter", async () => {
    const response = await request(app).get("/api/admin/users?role=SUPERUSER").set("Authorization", admin());
    expect(response.status).toBe(400);
    expect(mockPrisma.user.findMany).not.toHaveBeenCalled();
  });

  it("returns only unassigned in-progress orders when dispatchable", async () => {
    await request(app).get("/api/orders/admin/all?dispatchable=true").set("Authorization", admin()).expect(200);
    expect(mockPrisma.order.findMany.mock.calls[0][0].where).toEqual({
      status: { in: ["ACCEPTED_BY_LAUNDRY", "PICKED_UP", "WASHING", "READY_FOR_DELIVERY"] },
      deliveryAssignment: { is: null },
    });
  });

  it("rejects other dispatchable values", async () => {
    await request(app).get("/api/orders/admin/all?dispatchable=false").set("Authorization", admin()).expect(400);
  });

  it("limits payments to the newest N", async () => {
    await request(app).get("/api/payments/admin/all?limit=6").set("Authorization", admin()).expect(200);
    expect(mockPrisma.payment.findMany.mock.calls[0][0].take).toBe(6);
  });

  it.each(["0", "101", "2.5", "abc"])("rejects payment limit %s", async limit => {
    await request(app).get(`/api/payments/admin/all?limit=${limit}`).set("Authorization", admin()).expect(400);
    expect(mockPrisma.payment.findMany).not.toHaveBeenCalled();
  });

  it("keeps the filters admin-only", async () => {
    const owner = `Bearer ${createAuthToken({ id: 4, role: "LAUNDRY_OWNER" })}`;
    await request(app).get("/api/admin/users?role=DRIVER").set("Authorization", owner).expect(403);
    await request(app).get("/api/orders/admin/all?dispatchable=true").set("Authorization", owner).expect(403);
  });
});
