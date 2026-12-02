import { serviceSnapshot } from "../src/queries/bookedService.js";
import "dotenv/config";
import bcrypt from "bcryptjs";
import prisma from "../src/config/prisma.js";

const services = [
  { name: "Wash and Fold", description: "Normal washing and folding service", price: 350, unitType: "KG", estimatedTime: "24 hours" },
  { name: "Ironing", description: "Ironing service per item", price: 80, unitType: "ITEM", estimatedTime: "12 hours" },
];

async function seedDemo(tx, password) {
  // Serialize demo runs, including lookups without a business-wide unique key.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(4502301)`;
  const accounts = [
    ["ADMIN", "PressGo Admin", "admin@pressgo.com", "0711111111"],
    ["CUSTOMER", "Kithsiri", "kithsiri@pressgo.com", "0771234567"],
    ["LAUNDRY_OWNER", "Fresh Wash Owner", "owner@freshwash.com", "0722222222"],
    ["DRIVER", "PressGo Driver", "driver@pressgo.com", "0755555555"],
  ];
  const users = {};
  for (const [role, name, email, phone] of accounts) {
    const user = await tx.user.upsert({
      where: { email }, update: {}, create: { role, name, email, phone, password },
    });
    if (user.role !== role) throw new Error("Demo account role conflicts with existing data");
    users[role] = user.id;
  }

  const shopKey = { ownerId: users.LAUNDRY_OWNER, name: "Fresh Wash Laundry" };
  const shop = await tx.laundryShop.findFirst({ where: shopKey }) ??
    await tx.laundryShop.create({ data: {
      ...shopKey, address: "Peradeniya Road, Kandy", phone: "0812222222", openTime: "08:00", closeTime: "20:00",
    } });
  const items = [];
  for (const service of services) {
    const key = { laundryShopId: shop.id, name: service.name };
    const row = await tx.service.findFirst({ where: key, orderBy: { id: "asc" } }) ??
      await tx.service.create({ data: { ...key, ...service } });
    items.push({ serviceId: row.id, quantity: row.unitType === "KG" ? 2 : 5, price: row.price, serviceSnapshot: serviceSnapshot(row) });
  }

  const marker = { status: "PENDING", note: "Demo order created", changedBy: users.CUSTOMER };
  const existing = await tx.order.findFirst({ where: {
    customerId: users.CUSTOMER, laundryShopId: shop.id, statusHistory: { some: marker },
  } });
  if (!existing) {
    const totalAmount = items.reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);
    const platformAmount = totalAmount / 10;
    const pickupDate = new Date(Date.now() - 3600000);
    const history = [
      marker,
      { status: "ACCEPTED_BY_LAUNDRY", changedBy: users.LAUNDRY_OWNER },
      { status: "PICKED_UP", changedBy: users.DRIVER },
      { status: "WASHING", changedBy: users.LAUNDRY_OWNER },
      { status: "READY_FOR_DELIVERY", changedBy: users.LAUNDRY_OWNER },
      { status: "DELIVERED", changedBy: users.DRIVER },
      { status: "COMPLETED", changedBy: users.LAUNDRY_OWNER },
    ].map((entry, index) => ({ ...entry, createdAt: new Date(+pickupDate + index * 60000) }));
    await tx.order.create({ data: {
      customerId: users.CUSTOMER, laundryShopId: shop.id, pickupAddress: "No 25, Peradeniya Road, Kandy",
      createdAt: pickupDate, pickupDate, status: "COMPLETED", paymentStatus: "PAID", totalAmount,
      items: { create: items }, statusHistory: { create: history },
      payment: { create: { method: "CASH", amount: totalAmount, status: "PAID" } },
      commission: { create: { platformRate: 10, platformAmount, laundryShopAmount: totalAmount - platformAmount } },
      deliveryAssignment: { create: {
        driverId: users.DRIVER, assignedAt: history[1].createdAt,
        pickedUpAt: history[2].createdAt, deliveredAt: history[5].createdAt,
      } },
      review: { create: { rating: 5, comment: "Excellent demo service" } },
    } });
  }
  for (const data of [
    { userId: users.CUSTOMER, title: "Welcome to PressGo", message: "Your demo account is ready.", type: "SYSTEM" },
    { userId: users.DRIVER, title: "Demo Delivery Assigned", message: "You have a demo delivery assigned.", type: "DELIVERY" },
  ]) {
    if (!await tx.notification.findFirst({ where: data })) await tx.notification.create({ data });
  }
}

try {
  if (process.env.NODE_ENV === "production" || process.env.ALLOW_DEMO_SEED !== "true" ||
      !process.env.DEMO_PASSWORD || process.env.DEMO_PASSWORD.length < 12) {
    throw new Error("A non-production demo database, ALLOW_DEMO_SEED=true and a 12-character or longer DEMO_PASSWORD are required");
  }
  const password = await bcrypt.hash(process.env.DEMO_PASSWORD, 10);
  await prisma.$transaction((tx) => seedDemo(tx, password));
  console.log("Demo seed complete");
} catch (error) {
  console.error("Demo seed failed. Check the demo settings, database and account roles.", error.code ?? "");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
