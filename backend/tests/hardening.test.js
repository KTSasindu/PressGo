import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { jest } from "@jest/globals";
import request from "supertest";
import { createAuthToken } from "./helpers/auth.js";
import { createMockPrisma } from "./helpers/mockPrisma.js";

const mockPrisma = createMockPrisma();
mockPrisma.commission.upsert = jest.fn();

jest.unstable_mockModule("../src/config/prisma.js", () => ({
  default: mockPrisma,
}));

const { default: app } = await import("../src/server.js");

const customer = () => createAuthToken({ id: 21, role: "CUSTOMER", version: 3 });
const admin = () => createAuthToken({ id: 1, role: "ADMIN" });

beforeEach(() => {
  jest.clearAllMocks();
  mockPrisma.$transaction = jest.fn(callback => callback(mockPrisma));
});

describe("Email handling", () => {
  it("stores new accounts with a trimmed lowercase email", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockPrisma.user.create.mockImplementation(async ({ data }) => ({ id: 30, ...data }));

    const response = await request(app).post("/api/auth/register").send({
      name: "Kasun", email: "  Kasun@Gmail.COM ", password: "Password123",
    });

    expect(response.status).toBe(201);
    expect(mockPrisma.user.create.mock.calls[0][0].data.email).toBe("kasun@gmail.com");
  });

  it("looks up logins by the normalized email", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);
    await request(app).post("/api/auth/login").send({ email: "Kasun@Gmail.com", password: "x" });
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({ where: { email: "kasun@gmail.com" } });
  });
});

describe("Password change and sign-out everywhere", () => {
  it("rejects an incorrect current password without changing anything", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 21, password: await bcrypt.hash("Password123", 4) });

    const response = await request(app).patch("/api/auth/me/password")
      .set("Authorization", `Bearer ${customer()}`)
      .send({ currentPassword: "Wrong123", newPassword: "Newpassword1" });

    expect(response.status).toBe(400);
    expect(mockPrisma.user.update).not.toHaveBeenCalled();
  });

  it("changes the password, revokes older tokens and returns a new one", async () => {
    mockPrisma.user.findUnique.mockResolvedValue({ id: 21, password: await bcrypt.hash("Password123", 4) });
    mockPrisma.user.update.mockImplementation(async ({ data }) => ({
      id: 21, name: "C", email: "c@x.co", role: "CUSTOMER", sessionVersion: 4, password: data.password,
    }));

    const response = await request(app).patch("/api/auth/me/password")
      .set("Authorization", `Bearer ${customer()}`)
      .send({ currentPassword: "Password123", newPassword: "Newpassword1" });

    expect(response.status).toBe(200);
    const { where, data } = mockPrisma.user.update.mock.calls[0][0];
    expect(where).toEqual({ id: 21, sessionVersion: 3 });
    expect(data.sessionVersion).toEqual({ increment: 1 });
    expect(await bcrypt.compare("Newpassword1", data.password)).toBe(true);
    expect(jwt.decode(response.body.token).version).toBe(4);
    expect(response.body.user.password).toBeUndefined();
  });

  it("rejects reusing the current password", async () => {
    const response = await request(app).patch("/api/auth/me/password")
      .set("Authorization", `Bearer ${customer()}`)
      .send({ currentPassword: "Password123", newPassword: "Password123" });
    expect(response.status).toBe(400);
  });

  it("revokes every session on sign-out everywhere", async () => {
    mockPrisma.user.update.mockResolvedValue({ id: 21 });
    const response = await request(app).post("/api/auth/sign-out-everywhere")
      .set("Authorization", `Bearer ${customer()}`);
    expect(response.status).toBe(200);
    expect(mockPrisma.user.update.mock.calls[0][0].data).toEqual({ sessionVersion: { increment: 1 } });
  });

  it("requires sign-in for sign-out everywhere", async () => {
    const response = await request(app).post("/api/auth/sign-out-everywhere");
    expect(response.status).toBe(401);
  });
});

describe("Order quantities and money", () => {
  const booking = quantity => ({
    laundryShopId: 1, pickupAddress: "No 25, Peradeniya Road, Kandy",
    pickupDate: new Date(Date.now() + 86400000).toISOString(),
    items: [{ serviceId: 7, quantity }],
  });

  it.each([0.0001, 0.25, 100.5, 1e9])("rejects quantity %p", async quantity => {
    const response = await request(app).post("/api/orders")
      .set("Authorization", `Bearer ${createAuthToken({ id: 21, role: "CUSTOMER" })}`)
      .send(booking(quantity));
    expect(response.status).toBe(400);
    expect(mockPrisma.order.create).not.toHaveBeenCalled();
  });

  it("rounds the order total to cents", async () => {
    mockPrisma.$queryRaw = jest.fn().mockResolvedValue([{ id: 21, role: "CUSTOMER", sessionVersion: 0 }]);
    mockPrisma.laundryShop.findUnique.mockResolvedValue({
      id: 1, status: "ACTIVE", ownerId: 4,
      services: [{ id: 7, name: "Wash", unitType: "KG", price: "333.33" }],
    });
    mockPrisma.order.create.mockImplementation(async ({ data }) => ({ id: 99, ...data, items: [] }));

    const response = await request(app).post("/api/orders")
      .set("Authorization", `Bearer ${createAuthToken({ id: 21, role: "CUSTOMER" })}`)
      .send(booking(0.5));

    expect(response.status).toBe(201);
    expect(mockPrisma.order.create.mock.calls[0][0].data.totalAmount.toString()).toBe("166.67");
  });

  it("rounds the platform commission to cents", async () => {
    mockPrisma.order.findFirst.mockResolvedValue({ id: 5, customerId: 21, totalAmount: "333.33", status: "COMPLETED" });
    mockPrisma.payment.create.mockResolvedValue({ id: 8, status: "PAID" });
    mockPrisma.order.update.mockResolvedValue({});

    const response = await request(app).post("/api/payments")
      .set("Authorization", `Bearer ${admin()}`)
      .send({ orderId: 5, method: "CASH", amount: 333.33, status: "PAID" });

    expect(response.status).toBe(201);
    const { create } = mockPrisma.commission.upsert.mock.calls[0][0];
    expect(create.platformAmount.toString()).toBe("33.33");
    expect(create.laundryShopAmount.toString()).toBe("300");
  });

  it("rejects service prices with fractions of a cent", async () => {
    const response = await request(app).post("/api/services")
      .set("Authorization", `Bearer ${admin()}`)
      .send({ laundryShopId: 1, name: "Wash", price: 12.345, unitType: "KG" });
    expect(response.status).toBe(400);
  });
});

describe("Notification feed", () => {
  it("returns at most the 100 newest notifications", async () => {
    mockPrisma.notification.findMany.mockResolvedValue([]);
    await request(app).get("/api/notifications/my")
      .set("Authorization", `Bearer ${createAuthToken({ id: 21, role: "CUSTOMER" })}`);
    expect(mockPrisma.notification.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100 }));
  });
});
