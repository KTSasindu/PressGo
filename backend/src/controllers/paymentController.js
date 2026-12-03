import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";

const PLATFORM_RATE = 10; // percent of the order total

const orderScope = (user) => {
  if (user.role === "LAUNDRY_OWNER") return { laundryShop: { ownerId: user.id } };
  if (user.role === "CUSTOMER") return { customerId: user.id };
  return {};
};

async function recordStatus(tx, order, status) {
  await tx.order.update({ where: {
    id: order.id,
    ...(status === "PAID" || status === "PENDING" ? { status: { notIn: ["REJECTED", "CANCELLED"] } } : {}),
  }, data: { paymentStatus: status } });
  if (status === "PAID") {
    const platformAmount = new Prisma.Decimal(order.totalAmount).times(PLATFORM_RATE).div(100)
      .toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    await tx.commission.upsert({
      where: { orderId: order.id },
      update: {},
      create: {
        orderId: order.id, platformRate: PLATFORM_RATE, platformAmount,
        laundryShopAmount: new Prisma.Decimal(order.totalAmount).minus(platformAmount),
      },
    });
  }
  await tx.notification.create({ data: {
    userId: order.customerId, title: "Payment Status Updated",
    message: `Payment for order #${order.id} is now ${status}.`, type: "PAYMENT",
  } });
}

export const createPayment = async (req, res) => {
  const { orderId, method, amount, status = "PENDING" } = req.body;
  const order = await prisma.order.findFirst({ where: { id: orderId, ...orderScope(req.user) } });
  if (!order) return res.status(404).json({ message: "Order not found" });
  if (status === "REFUNDED") return res.status(409).json({ message: "A refund requires a paid record" });
  if (!new Prisma.Decimal(order.totalAmount).equals(amount)) {
    return res.status(400).json({ message: "Payment amount must match the order total" });
  }

  try {
    const payment = await prisma.$transaction(async (tx) => {
      const row = await tx.payment.create({ data: { orderId, method, amount: order.totalAmount, status } });
      await recordStatus(tx, order, status);
      return row;
    });
    res.status(201).json({ message: "Payment recorded successfully", payment });
  } catch (error) {
    if (error.code === "P2025") return res.status(409).json({ message: "This order is closed for payment" });
    if (error.code === "P2002") return res.status(409).json({ message: "Payment already exists" });
    throw error;
  }
};

export const updatePaymentStatus = async (req, res) => {
  const { status } = req.body;
  const payment = await prisma.payment.findFirst({
    where: { id: Number(req.params.id), order: orderScope(req.user) }, include: { order: true },
  });
  if (!payment) return res.status(404).json({ message: "Payment not found" });
  const { order, ...current } = payment;
  if (current.status === status) return res.json({ message: "Payment status unchanged", payment: current });

  if (status === "PAID" && !new Prisma.Decimal(current.amount).equals(order.totalAmount)) {
    return res.status(409).json({ message: "Payment amount differs from the order total" });
  }
  const transitions = {
    PENDING: ["PAID", "FAILED"], FAILED: ["PENDING", "PAID"], PAID: ["REFUNDED"], REFUNDED: [],
  };
  if (!transitions[current.status]?.includes(status)) {
    return res.status(409).json({ message: "Invalid payment status transition" });
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const row = await tx.payment.update({ where: { id: payment.id, status: payment.status }, data: { status } });
      await recordStatus(tx, order, status);
      return row;
    });
    res.json({ message: "Payment status updated successfully", payment: updated });
  } catch (error) {
    if (error.code === "P2025") return res.status(409).json({ message: "Payment changed. Refresh and retry." });
    throw error;
  }
};

export const getAllPayments = async (req, res) => {
  const limit = req.query.limit === undefined ? undefined : Number(req.query.limit);
  if (limit !== undefined && !(Number.isInteger(limit) && limit >= 1 && limit <= 100)) {
    return res.status(400).json({ message: "limit must be a whole number from 1 to 100" });
  }
  try {
    const payments = await prisma.payment.findMany({
      take: limit,
      include: {
        order: {
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
            laundryShop: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ payments });
  } catch (error) {
    console.error("Get payments error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const getPaymentByOrder = async (req, res) => {
  try {
    const { orderId } = req.params;

    const payment = await prisma.payment.findFirst({
      where: {
        orderId: Number(orderId),
        order: orderScope(req.user),
      },
      include: {
        order: true,
      },
    });

    if (!payment) {
      return res.status(404).json({
        message: "Payment not found for this order",
      });
    }

    res.json({ payment });
  } catch (error) {
    console.error("Get payment error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};