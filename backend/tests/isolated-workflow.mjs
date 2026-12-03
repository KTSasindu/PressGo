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
const password = process.env.PRESSGO_BROWSER_TEST_PASSWORD || randomBytes(18).toString("hex") + "Aa1";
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
  const profile = { name: "Updated Customer", phone: "+94 77 1234567" };
  await api.get("/api/auth/me").expect(401);
  await api.patch("/api/auth/me").set(auth(customer.token)).send({ ...profile, role: "ADMIN" }).expect(400);
  const saved = await api.patch("/api/auth/me").set(auth(customer.token)).send(profile).expect(200);
  assert.equal(saved.body.user.password, undefined);
  const current = await api.get("/api/auth/me").set(auth(customer.token)).expect(200);
  assert.equal(current.body.user.name, profile.name);
  assert.equal(current.body.user.phone, profile.phone);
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
  const publicShop = (await api.get(`/api/laundries/${shop.id}`).expect(200)).body.shop;
  assert.deepEqual(Object.keys(publicShop.owner).sort(), ["id", "name"]);
  assert.equal(publicShop.phone, "0712345678");
  const pickupDate = new Date(Date.now() + 86400000).toISOString();
  const shopForm = { ownerId: owner.id, name: "Second Test Shop", address: "Test address", phone: "0705555555" };
  await api.post("/api/laundries").set(auth(owner.token)).send(shopForm).expect(403);
  const { body: { shop: second } } = await api.post("/api/laundries").set(auth(admin.token)).send(shopForm).expect(201);
  const owned = await api.get("/api/laundries/owner/shops").set(auth(owner.token)).expect(200);
  assert.deepEqual(owned.body.shops.map(row => row.id), [shop.id, second.id]);
  const { body: { service } } = await api.post("/api/services").set(auth(owner.token)).send({
    laundryShopId: second.id, name: "Fold", price: 100, unitType: "ITEM",
  }).expect(201);
  for (const endpoint of ["/laundries/owner/my-shop", "/services/owner/my-services", "/orders/owner/orders"]) {
    await api.get("/api" + endpoint).query({ shopId: second.id }).set(auth(otherOwner.token)).expect(404);
  }
  const catalog = await api.get("/api/services/owner/my-services").query({ shopId: second.id }).set(auth(owner.token)).expect(200);
  assert.deepEqual(catalog.body.services.map(row => row.id), [service.id]);
  const booking = { laundryShopId: second.id, pickupAddress: "Second shop pickup", pickupDate, items: [{ serviceId: service.id, quantity: 1 }] };
  await api.post("/api/orders").set(auth(customer.token)).send({ ...booking, pickupDate: new Date(0).toISOString() }).expect(400);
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
  const roleChange = (actor, accountId, role) => api.patch(`/api/admin/users/${accountId}/role`)
    .set(auth(actor.token)).send({ role });
  await roleChange(admin, owner.id, "CUSTOMER").expect(409);
  await roleChange(admin, driver.id, "CUSTOMER").expect(409);
  await roleChange(admin, customer.id, "DRIVER").expect(409);
  const delivery = suffix => api.patch(`/api/deliveries/${assignment.id}/${suffix}`).set(auth(driver.token)).send({});
  await api.patch(`/api/deliveries/${assignment.id}/picked-up`).set(auth(otherDriver.token)).send({}).expect(403);
  await delivery("delivered").expect(409);
  await delivery("picked-up").expect(200);
  await api.patch(orderPath + "/status").set(auth(customer.token)).send({ status: "CANCELLED" }).expect(409);
  await delivery("picked-up").expect(409);
  const washing = await Promise.all([transition("WASHING"), transition("WASHING")]);
  assert.deepEqual(washing.map(result => result.status).sort(), [200, 409]);
  await transition("READY_FOR_DELIVERY").expect(200);
  await delivery("delivered").expect(200);
  await transition("COMPLETED").expect(200);
  const reviewBody = { orderId: order.id, rating: 4 };
  const { body: { review } } = await api.post("/api/reviews").set(auth(customer.token)).send(reviewBody).expect(201);
  const visibility = (token, isHidden) => api.patch(`/api/reviews/${review.id}/visibility`).set(auth(token)).send({ isHidden });
  await visibility(owner.token, true).expect(403);
  await visibility(admin.token, true).expect(200);
  const publicReviews = () => api.get(`/api/reviews/shop/${shop.id}`).expect(200);
  assert.ok(!(await publicReviews()).body.reviews.some(row => row.id === review.id));
  await api.post("/api/reviews").set(auth(customer.token)).send(reviewBody).expect(400);
  await visibility(admin.token, false).expect(200);
  assert.ok((await publicReviews()).body.reviews.some(row => row.id === review.id));

  const pay = amount => api.post("/api/payments").set(auth(owner.token)).send({
    orderId: order.id, method: "CASH", amount, status: "PAID",
  });
  const amount = Number(shop.services[0].price) * 2;
  await pay(amount + 1).expect(400);
  const payments = await Promise.all([pay(String(amount)), pay(amount)]);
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
  const stats = async () => (await api.get("/api/admin/dashboard-stats").set(auth(admin.token)).expect(200)).body.stats;
  const beforeRefund = await stats();
  const refund = status => api.patch(`/api/payments/${payment.id}/status`).set(auth(admin.token)).send({ status });
  await refund("REFUNDED").expect(200);
  await refund("REFUNDED").expect(200);
  await refund("PAID").expect(409);
  const afterRefund = await stats();
  assert.equal(Number(beforeRefund.totalRevenue) - Number(afterRefund.totalRevenue), amount);
  assert.equal(Number(beforeRefund.platformRevenue) - Number(afterRefund.platformRevenue), amount / 10);

  const place = () => api.post("/api/orders").set(auth(customer.token)).send(booking).expect(201);
  const change = (id, token, status) => api.patch(`/api/orders/${id}/status`).set(auth(token)).send({ status });
  const { body: { order: cancelled } } = await place();
  const ownedOrders = await api.get("/api/orders/owner/orders").query({ shopId: second.id }).set(auth(owner.token)).expect(200);
  assert.deepEqual(ownedOrders.body.orders.map(row => row.id), [cancelled.id]);
  await api.get(`/api/orders/${cancelled.id}`).set(auth(owner.token)).expect(200);
  await api.get(`/api/orders/${cancelled.id}`).set(auth(otherOwner.token)).expect(403);
  await change(cancelled.id, otherCustomer.token, "CANCELLED").expect(403);
  await change(cancelled.id, customer.token, "ACCEPTED_BY_LAUNDRY").expect(403);
  await change(cancelled.id, owner.token, "ACCEPTED_BY_LAUNDRY").expect(200);
  const dispatch = await api.post("/api/deliveries/assign").set(auth(admin.token)).send({ orderId: cancelled.id, driverId: driver.id }).expect(201);
  await change(cancelled.id, customer.token, "CANCELLED").expect(200);
  await change(cancelled.id, customer.token, "CANCELLED").expect(409);
  await api.patch(`/api/deliveries/${dispatch.body.assignment.id}/picked-up`).set(auth(driver.token)).send({}).expect(409);
  const ledger = await api.get("/api/deliveries/my-deliveries").set(auth(driver.token)).expect(200);
  assert.ok(ledger.body.deliveries.some(row => row.orderId === cancelled.id && row.order.status === "CANCELLED"));
  assert.equal(await prisma.notification.count({ where: { userId: driver.id, message: `Order #${cancelled.id} is now CANCELLED.` } }), 1);
  const { body: { order: rejected } } = await place();
  await change(rejected.id, owner.token, "REJECTED").expect(200);
  await change(rejected.id, owner.token, "ACCEPTED_BY_LAUNDRY").expect(409);
  await api.post("/api/payments").set(auth(owner.token)).send({ orderId: rejected.id, method: "CASH", amount: 100, status: "PAID" }).expect(409);
  assert.equal(await prisma.payment.count({ where: { orderId: rejected.id } }), 0);
  const { body: { order: prepaid } } = await place();
  const prepaidPayment = await api.post("/api/payments").set(auth(owner.token)).send({
    orderId: prepaid.id, amount: "100.00", method: "CASH", status: "PENDING",
  }).expect(201);
  const updatePrepaid = status => api.patch(`/api/payments/${prepaidPayment.body.payment.id}/status`).set(auth(owner.token)).send({ status });
  await updatePrepaid("REFUNDED").expect(409);
  await updatePrepaid("PAID").expect(200);
  await change(prepaid.id, customer.token, "CANCELLED").expect(200);
  assert.equal((await api.get(`/api/orders/${prepaid.id}`).set(auth(customer.token)).expect(200)).body.order.paymentStatus, "PAID");
  await updatePrepaid("REFUNDED").expect(200);

  const { body: { order: competing } } = await place();
  await change(competing.id, owner.token, "ACCEPTED_BY_LAUNDRY").expect(200);
  const assigned = await api.post("/api/deliveries/assign").set(auth(admin.token)).send({ orderId: competing.id, driverId: driver.id }).expect(201);
  const race = await Promise.all([
    change(competing.id, customer.token, "CANCELLED"),
    api.patch(`/api/deliveries/${assigned.body.assignment.id}/picked-up`).set(auth(driver.token)).send({}),
  ]);
  assert.deepEqual(race.map(response => response.status).sort(), [200, 409]);
  const final = (await api.get(`/api/orders/${competing.id}`).set(auth(customer.token)).expect(200)).body.order;
  assert.equal(final.statusHistory.length, 3);
  assert.equal(Boolean(final.deliveryAssignment.pickedUpAt), final.status === "PICKED_UP");
  assert.ok(["CANCELLED", "PICKED_UP"].includes(final.status));
  console.log("Verified profile, multi-shop onboarding, review moderation, refund accounting, cancellation, rejection and driver history");
  const retryBooking = { ...booking, requestId: randomBytes(16).toString("hex") };
  const sendBooking = (actor, payload) => api.post("/api/orders").set(auth(actor.token)).send(payload);
  await sendBooking(customer, { ...booking, items: [{ serviceId: service.id, quantity: 0.5 }] }).expect(400);
  const retries = await Promise.all([sendBooking(customer, retryBooking), sendBooking(customer, retryBooking)]);
  assert.deepEqual(retries.map(r => r.status).sort(), [200, 201]);
  const bookedId = retries[0].body.order.id;
  assert.equal(retries[1].body.order.id, bookedId);
  assert.equal(await prisma.notification.count({ where: { userId: owner.id, message: `Order #${bookedId} is awaiting acceptance.` } }), 1);
  await sendBooking(customer, { ...retryBooking, pickupAddress: "Changed address" }).expect(409);
  assert.notEqual((await sendBooking(otherCustomer, retryBooking).expect(201)).body.order.id, bookedId);
  console.log("Verified customer-scoped booking retries, side effects, item quantities and public shop contact fields");

  // A restored role must never reactivate an earlier login.
  await roleChange(admin, otherOwner.id, "LAUNDRY_OWNER").expect(200);
  await api.get("/api/auth/me").set(auth(otherOwner.token)).expect(200);
  await roleChange(admin, otherOwner.id, "CUSTOMER").expect(200);
  await roleChange(admin, otherOwner.id, "LAUNDRY_OWNER").expect(200);
  await api.get("/api/auth/me").set(auth(otherOwner.token)).expect(401);
  const restored = await login("other-owner@example.test");
  await api.get("/api/auth/me").set(auth(restored.token)).expect(200);

  const { body: { order: dispatchOrder } } = await place();
  await change(dispatchOrder.id, owner.token, "ACCEPTED_BY_LAUNDRY").expect(200);
  const [dispatchAttempt, roleAttempt] = await Promise.all([
    api.post("/api/deliveries/assign").set(auth(admin.token)).send({ orderId: dispatchOrder.id, driverId: otherDriver.id }),
    roleChange(admin, otherDriver.id, "CUSTOMER"),
  ]);
  assert.ok((dispatchAttempt.status === 201 && roleAttempt.status === 409) ||
    (dispatchAttempt.status === 400 && roleAttempt.status === 200));
  const savedDriver = await prisma.user.findUniqueOrThrow({ where: { id: otherDriver.id }, select: { role: true } });
  assert.equal(Boolean(await prisma.deliveryAssignment.findUnique({ where: { orderId: dispatchOrder.id } })), savedDriver.role === "DRIVER");

  await api.patch(`/api/services/${service.id}`).set(auth(owner.token)).send({
    name: "Changed catalog service", unitType: "KG", price: 150, description: "New terms",
  }).expect(200);
  const detail = await api.get(`/api/orders/${bookedId}`).set(auth(customer.token)).expect(200);
  const repeat = await sendBooking(customer, retryBooking).expect(200);
  for (const receipt of [detail.body.order, repeat.body.order]) {
    assert.equal(receipt.items[0].service.name, "Fold");
    assert.equal(receipt.items[0].service.unitType, "ITEM");
    assert.equal(receipt.items[0].service.description, null);
    assert.equal(Number(receipt.items[0].service.price), 100);
  }
  assert.equal((await api.get(`/api/laundries/${second.id}`).expect(200)).body.shop.services[0].name, "Changed catalog service");
  console.log("Booked service terms and unit price survived catalog changes and booking retries");

  const listed = async () => (await api.get(`/api/laundries/${second.id}`).expect(200)).body.shop.services.some(row => row.id === service.id);
  await api.delete(`/api/services/${service.id}`).set(auth(owner.token)).expect(409);
  await api.patch(`/api/services/${service.id}`).set(auth(owner.token)).send({ isActive: false }).expect(200);
  assert.equal(await listed(), false);
  await api.post("/api/orders").set(auth(customer.token)).send(booking).expect(400);
  const ownerCatalog = await api.get("/api/services/owner/my-services").query({ shopId: second.id }).set(auth(owner.token)).expect(200);
  assert.equal(ownerCatalog.body.services.find(row => row.id === service.id).isActive, false);
  await api.patch(`/api/services/${service.id}`).set(auth(owner.token)).send({ isActive: true }).expect(200);
  assert.equal(await listed(), true);
  console.log("A booked service can be retired from booking and restored, but not deleted");

  const a = await createOperator("ADMIN", "admin-a@example.test");
  const b = await createOperator("ADMIN", "admin-b@example.test");
  const demotions = await Promise.all([roleChange(a, b.id, "CUSTOMER"), roleChange(b, a.id, "CUSTOMER")]);
  assert.deepEqual(demotions.map(r => r.status).sort(), [200, 401]);
  assert.equal(await prisma.user.count({ where: { id: { in: [a.id, b.id] }, role: "ADMIN" } }), 1);
  console.log("Verified idempotent role changes, session revocation, work ownership and competing account updates");
} finally {
  await prisma.$disconnect();
}
