// Invoke explicitly after migrate deploy on a new, empty, disposable database.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import request from "supertest";

const url = process.env.PRESSGO_TEST_DATABASE_URL;
if (process.env.NODE_ENV !== "test" || !url || !new URL(url).pathname.endsWith("_test")) {
  throw new Error("Requires NODE_ENV=test and an explicit PRESSGO_TEST_DATABASE_URL ending in _test");
}
process.env.DATABASE_URL = url;
process.env.JWT_SECRET = randomBytes(32).toString("hex");
const password = randomBytes(18).toString("hex") + "Aa1";
const { default: prisma } = await import("../src/config/prisma.js");
const { default: app } = await import("../src/server.js");
const api = request(app);
const auth = token => ({ Authorization: `Bearer ${token}` });

async function fixtureIds() {
  const tables = ["user", "laundryShop", "service", "order", "orderItem", "payment",
    "commission", "deliveryAssignment", "orderStatusHistory", "review", "notification"];
  return Promise.all(tables.map(table => prisma[table].findMany({ select: { id: true }, orderBy: { id: "asc" } })));
}

async function login(email) {
  const { body } = await api.post("/api/auth/login").send({ email, password }).expect(200);
  assert.equal(body.user.password, undefined);
  return { token: body.token, id: body.user.id };
}

try {
  assert.ok((await fixtureIds()).every(rows => rows.length === 0), "An empty test database is required");
  const seed = () => execFileSync(process.execPath, ["prisma/seed.js"], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    env: { ...process.env, ALLOW_DEMO_SEED: "true", DEMO_PASSWORD: password },
    stdio: "inherit",
  });
  seed();
  const first = await fixtureIds();
  seed();
  assert.deepEqual(await fixtureIds(), first);
  assert.deepEqual(first.map(rows => rows.length), [4, 1, 2, 1, 2, 1, 1, 1, 7, 1, 2]);
  console.log("Repeated seed preserved all fixture IDs and counts");

  const admin = await login("admin@pressgo.com");
  const owner = await login("owner@freshwash.com");
  const driver = await login("driver@pressgo.com");
  const otherCustomer = await login("kithsiri@pressgo.com");
  const account = { name: "Test Customer", email: "qa@example.test", password };
  await api.post("/api/auth/register").send({ ...account, role: "ADMIN" }).expect(400);
  await api.post("/api/auth/register").send(account).expect(201);
  const customer = await login(account.email);
  const { body: { shops: [shop] } } = await api.get("/api/laundries/active").expect(200);
  await api.patch(`/api/laundries/${shop.id}`).set(auth(owner.token)).send({ phone: "0712345678" }).expect(200);
  await api.patch(`/api/laundries/${shop.id}`).set(auth(owner.token)).send({ status: "INACTIVE" }).expect(403);

  async function createOperator(role, email) {
    const { body: { user } } = await api.post("/api/auth/register").send({ ...account, email }).expect(201);
    await api.patch(`/api/admin/users/${user.id}/role`).set(auth(admin.token)).send({ role }).expect(200);
    return login(email);
  }
  const otherOwner = await createOperator("LAUNDRY_OWNER", "other-owner@example.test");
  const otherDriver = await createOperator("DRIVER", "other-driver@example.test");
  await api.patch(`/api/laundries/${shop.id}`).set(auth(otherOwner.token)).send({ name: "Other shop" }).expect(403);
  const pickupDate = new Date(Date.now() + 86400000).toISOString();
  const { body: { order } } = await api.post("/api/orders").set(auth(customer.token)).send({
    laundryShopId: shop.id, pickupAddress: "Test pickup address", pickupDate,
    items: [{ serviceId: shop.services[0].id, quantity: 2 }],
  }).expect(201);
  assert.equal(order.pickupDate, pickupDate);
  const orderPath = `/api/orders/${order.id}`;
  const transition = status => api.patch(orderPath + "/status").set(auth(owner.token)).send({ status });
  await api.get(orderPath).set(auth(otherCustomer.token)).expect(403);
  await transition("WASHING").expect(409);
  await transition("ACCEPTED_BY_LAUNDRY").expect(200);
  const assign = { orderId: order.id, driverId: driver.id, deliveryNote: "Test handoff" };
  await api.post("/api/deliveries/assign").set(auth(owner.token)).send(assign).expect(403);
  const { body: { assignment } } = await api.post("/api/deliveries/assign").set(auth(admin.token)).send(assign).expect(201);
  assert.equal(assignment.deliveryNote, assign.deliveryNote);
  const delivery = suffix => api.patch(`/api/deliveries/${assignment.id}/${suffix}`).set(auth(driver.token)).send({});
  await api.patch(`/api/deliveries/${assignment.id}/picked-up`).set(auth(otherDriver.token)).send({}).expect(403);
  await delivery("delivered").expect(409);
  await delivery("picked-up").expect(200);
  await delivery("picked-up").expect(409);
  const washing = await Promise.all([transition("WASHING"), transition("WASHING")]);
  assert.deepEqual(washing.map(result => result.status).sort(), [200, 409]);
  await transition("READY_FOR_DELIVERY").expect(200);
  await delivery("delivered").expect(200);
  await transition("COMPLETED").expect(200);
  await api.post("/api/reviews").set(auth(customer.token)).send({ orderId: order.id, rating: 4 }).expect(201);

  const pay = amount => api.post("/api/payments").set(auth(owner.token)).send({
    orderId: order.id, method: "CASH", amount, status: "PAID",
  });
  const amount = Number(shop.services[0].price) * 2;
  await pay(amount + 1).expect(400);
  const payments = await Promise.all([pay(amount), pay(amount)]);
  assert.deepEqual(payments.map(result => result.status).sort(), [201, 409]);
  const payment = payments.find(result => result.status === 201).body.payment;
  await api.patch(`/api/payments/${payment.id}/status`).set(auth(otherOwner.token)).send({ status: "REFUNDED" }).expect(404);
  await api.patch(`/api/payments/${payment.id}/status`).set(auth(owner.token)).send({ status: "PAID" }).expect(200);
  await api.get(`/api/payments/order/${order.id}`).set(auth(otherCustomer.token)).expect(404);
  const { body: { orders } } = await api.get("/api/orders/my-orders").set(auth(customer.token)).expect(200);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].payment.status, "PAID");
  const commission = await prisma.commission.findUniqueOrThrow({ where: { orderId: order.id } });
  assert.equal(Number(commission.platformAmount), amount / 10);
  const { body: { order: details } } = await api.get(orderPath).set(auth(customer.token)).expect(200);
  assert.equal(details.statusHistory.length, 7);
  const { body: { count } } = await api.patch("/api/notifications/my/read").set(auth(customer.token)).expect(200);
  assert.ok(count > 0);
  assert.ok(await prisma.notification.count({ where: { userId: driver.id, isRead: false } }));
  await api.patch(`/api/admin/users/${customer.id}/role`).set(auth(admin.token)).send({ role: "DRIVER" }).expect(200);
  await api.get("/api/orders/my-orders").set(auth(customer.token)).expect(401);
  console.log("Verified four-role order, payment, commission, notification, ownership and stale-session checks");
} finally {
  await prisma.$disconnect();
}
