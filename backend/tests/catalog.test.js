import { jest } from "@jest/globals";
import request from "supertest";
import { createAuthToken } from "./helpers/auth.js";
import { createMockPrisma } from "./helpers/mockPrisma.js";

const mockPrisma = createMockPrisma();

jest.unstable_mockModule("../src/config/prisma.js", () => ({
  default: mockPrisma,
}));

const { default: app } = await import("../src/server.js");

const owner = () => createAuthToken({ id: 4, role: "LAUNDRY_OWNER" });
const ownedService = { id: 7, laundryShopId: 1, laundryShop: { id: 1, ownerId: 4 } };

beforeEach(() => {
  jest.clearAllMocks();
  mockPrisma.$transaction = jest.fn(callback => callback(mockPrisma));
});

describe("Public shop catalog", () => {
  it("hides deactivated shops and retired services on the shop page", async () => {
    mockPrisma.laundryShop.findFirst.mockResolvedValue(null);

    const response = await request(app).get("/api/laundries/3");

    expect(response.status).toBe(404);
    const { where, include } = mockPrisma.laundryShop.findFirst.mock.calls[0][0];
    expect(where).toEqual({ id: 3, status: "ACTIVE" });
    expect(include.services).toEqual({ where: { isActive: true } });
  });

  it("lists only bookable services in discovery", async () => {
    mockPrisma.laundryShop.findMany.mockResolvedValue([]);
    await request(app).get("/api/laundries/active");
    expect(mockPrisma.laundryShop.findMany.mock.calls[0][0].include.services).toEqual({ where: { isActive: true } });
  });

  it("lists only active services of active shops by shop ID", async () => {
    mockPrisma.service.findMany.mockResolvedValue([]);
    await request(app).get("/api/services/shop/1");
    expect(mockPrisma.service.findMany.mock.calls[0][0].where).toEqual({
      laundryShopId: 1, isActive: true, laundryShop: { status: "ACTIVE" },
    });
  });
});

describe("Service retirement", () => {
  it("lets an owner retire a service", async () => {
    mockPrisma.service.findUnique.mockResolvedValue(ownedService);
    mockPrisma.service.update.mockResolvedValue({ id: 7, isActive: false });

    const response = await request(app).patch("/api/services/7")
      .set("Authorization", `Bearer ${owner()}`)
      .send({ isActive: false });

    expect(response.status).toBe(200);
    expect(mockPrisma.service.update.mock.calls[0][0].data.isActive).toBe(false);
  });

  it("rejects a non-boolean retirement flag", async () => {
    const response = await request(app).patch("/api/services/7")
      .set("Authorization", `Bearer ${owner()}`)
      .send({ isActive: "no" });
    expect(response.status).toBe(400);
  });

  it("does not let another owner retire the service", async () => {
    mockPrisma.service.findUnique.mockResolvedValue({ ...ownedService, laundryShop: { id: 1, ownerId: 99 } });
    const response = await request(app).patch("/api/services/7")
      .set("Authorization", `Bearer ${owner()}`)
      .send({ isActive: false });
    expect(response.status).toBe(403);
    expect(mockPrisma.service.update).not.toHaveBeenCalled();
  });

  it("points owners to retirement when a booked service cannot be deleted", async () => {
    mockPrisma.service.findUnique.mockResolvedValue(ownedService);
    mockPrisma.service.delete.mockRejectedValue(Object.assign(new Error("fk"), { code: "P2003" }));

    const response = await request(app).delete("/api/services/7").set("Authorization", `Bearer ${owner()}`);

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/Retire it instead/);
  });

  it("refuses bookings for retired services", async () => {
    mockPrisma.$queryRaw = jest.fn().mockResolvedValue([{ id: 21, role: "CUSTOMER", sessionVersion: 0 }]);
    mockPrisma.laundryShop.findUnique.mockResolvedValue({ id: 1, status: "ACTIVE", ownerId: 4, services: [] });

    const response = await request(app).post("/api/orders")
      .set("Authorization", `Bearer ${createAuthToken({ id: 21, role: "CUSTOMER" })}`)
      .send({
        laundryShopId: 1, pickupAddress: "No 25, Peradeniya Road, Kandy",
        pickupDate: new Date(Date.now() + 86400000).toISOString(),
        items: [{ serviceId: 7, quantity: 1 }],
      });

    expect(response.status).toBe(400);
    expect(mockPrisma.laundryShop.findUnique.mock.calls[0][0].include.services.where).toEqual({ id: { in: [7] }, isActive: true });
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });
});
