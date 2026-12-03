import { bookedOrder, serviceSnapshot } from "../queries/bookedService.js";
import { lockAccounts } from "../queries/lockedAccounts.js";
import { findOwnerShop } from "../queries/ownerShop.js";
import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";

const bookingDetails = { items: { include: { service: true } }, laundryShop: true, statusHistory: true };

function sameBooking(previous, requested) {
  const lines = items => items.map(item => `${item.serviceId}:${new Prisma.Decimal(item.quantity)}`).sort();
  return previous.laundryShopId === requested.laundryShopId &&
    previous.pickupAddress === requested.pickupAddress &&
    previous.pickupDate.getTime() === Date.parse(requested.pickupDate) &&
    JSON.stringify(lines(previous.items)) === JSON.stringify(lines(requested.items));
}

export const createOrder = async (req, res) => {
  const { laundryShopId, pickupAddress, pickupDate, items, requestId } = req.body;
  const customerId = req.user.id;
  const result = await prisma.$transaction(async tx => {
    const [customer] = await lockAccounts(tx, customerId);
    if (customer?.role !== "CUSTOMER" || customer.sessionVersion !== req.user.sessionVersion) {
      return { status: 401, message: "Please sign in again" };
    }
    if (requestId) {
      const previous = await tx.order.findUnique({
        where: { customerId_requestId: { customerId, requestId } }, include: bookingDetails,
      });
      if (previous) {
        return sameBooking(previous, req.body)
          ? { status: 200, message: "Order already placed", order: previous }
          : { status: 409, message: "This booking request ID was already used for different pickup details" };
      }
    }
    if (Date.parse(pickupDate) <= Date.now()) return { status: 400, message: "Choose a future pickup time" };
    const shop = await tx.laundryShop.findUnique({
      where: { id: laundryShopId },
      include: { services: { where: { id: { in: items.map(item => item.serviceId) }, isActive: true } } },
    });
    if (shop?.status !== "ACTIVE") return { status: 404, message: "Active laundry shop not found" };
    const catalog = new Map(shop.services.map(service => [service.id, service]));
    let totalAmount = new Prisma.Decimal(0);
    const orderItems = [];
    for (const { serviceId, quantity } of items) {
      const service = catalog.get(serviceId);
      if (!service) return { status: 400, message: `Invalid service selected: ${serviceId}` };
      if (service.unitType === "ITEM" && !Number.isSafeInteger(quantity)) {
        return { status: 400, message: "Item-based services require whole quantities" };
      }
      totalAmount = totalAmount.plus(new Prisma.Decimal(service.price).times(quantity));
      orderItems.push({ serviceId, quantity, price: service.price, serviceSnapshot: serviceSnapshot(service) });
    }
    // Store money in whole cents so payment amounts and commissions reconcile exactly.
    totalAmount = totalAmount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    const order = await tx.order.create({
      data: {
        customerId, requestId, laundryShopId, pickupAddress, pickupDate: new Date(pickupDate), totalAmount,
        items: { create: orderItems },
        statusHistory: { create: { status: "PENDING", note: "Order created by customer", changedBy: customerId } },
      },
      include: bookingDetails,
    });
    await tx.notification.create({ data: {
      userId: shop.ownerId, title: "New laundry order", message: `Order #${order.id} is awaiting acceptance.`, type: "ORDER_STATUS",
    } });
    return { status: 201, message: "Order created successfully", order };
  });
  const { status, ...body } = result;
  res.status(status).json(body.order ? { ...body, order: bookedOrder(body.order) } : body);
};

export const getMyOrders = async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      where: {
        customerId: req.user.id,
      },
      include: {
        payment: true,
        laundryShop: true,
        items: {
          include: {
            service: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ orders: orders.map(bookedOrder) });
  } catch (error) {
    console.error("Get my orders error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const getLaundryOwnerOrders = async (req, res) => {
  try {
    const shop = await findOwnerShop(req);

    if (!shop) {
      return res.status(404).json({
        message: "No laundry shop assigned to this owner",
      });
    }

    const orders = await prisma.order.findMany({
      where: {
        laundryShopId: shop.id,
      },
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
          },
        },
        items: {
          include: {
            service: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ orders: orders.map(bookedOrder) });
  } catch (error) {
    console.error("Get owner orders error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

// Orders an admin can still hand to a driver: in progress and not yet assigned.
const DISPATCHABLE = ["ACCEPTED_BY_LAUNDRY", "PICKED_UP", "WASHING", "READY_FOR_DELIVERY"];

export const getAllOrders = async (req, res) => {
  const { dispatchable } = req.query;
  if (dispatchable !== undefined && dispatchable !== "true") {
    return res.status(400).json({ message: "dispatchable must be true when provided" });
  }
  try {
    const orders = await prisma.order.findMany({
      where: dispatchable ? { status: { in: DISPATCHABLE }, deliveryAssignment: { is: null } } : undefined,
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
        items: {
          include: {
            service: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ orders: orders.map(bookedOrder) });
  } catch (error) {
    console.error("Get all orders error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await prisma.order.findUnique({
      where: { id: Number(id) },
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
        items: {
          include: {
            service: true,
          },
        },
        payment: true,
        review: true,
        statusHistory: {
          orderBy: {
            createdAt: "asc",
          },
        },
        deliveryAssignment: {
          include: {
            driver: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    if (req.user.role === "CUSTOMER" && order.customerId !== req.user.id) {
      return res.status(403).json({
        message: "You can only view your own orders",
      });
    }

    if (req.user.role === "LAUNDRY_OWNER" && order.laundryShop.ownerId !== req.user.id) {
      return res.status(403).json({ message: "You can only view orders of your own laundry shop" });
    }

    res.json({ order: bookedOrder(order) });
  } catch (error) {
    console.error("Get order error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, note } = req.body;

    const order = await prisma.order.findUnique({
      where: { id: Number(id) },
      include: {
        laundryShop: true,
      },
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    if (
      req.user.role === "LAUNDRY_OWNER" &&
      order.laundryShop.ownerId !== req.user.id
    ) {
      return res.status(403).json({
        message: "You can only update orders of your own laundry shop",
      });
    }

    if (req.user.role === "CUSTOMER" && (order.customerId !== req.user.id || status !== "CANCELLED")) {
      return res.status(403).json({ message: "Customers can only cancel their own orders" });
    }

    const nextStatuses = {
      PENDING: ["ACCEPTED_BY_LAUNDRY", "REJECTED", "CANCELLED"],
      ACCEPTED_BY_LAUNDRY: ["CANCELLED"],
      PICKED_UP: ["WASHING"],
      WASHING: ["READY_FOR_DELIVERY"],
      DELIVERED: ["COMPLETED"],
    };
    if (!nextStatuses[order.status]?.includes(status)) {
      return res.status(409).json({ message: "Invalid transition from the current order status" });
    }

    const updatedOrder = await prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id: order.id, status: order.status },
        data: { status, statusHistory: { create: { status, note, changedBy: req.user.id } } },
        include: {
          items: { include: { service: true } }, laundryShop: true,
          deliveryAssignment: { select: { driverId: true } },
          statusHistory: { orderBy: { createdAt: "desc" } },
        },
      });
      const recipients = new Set([order.customerId]);
      if (req.user.role === "CUSTOMER") recipients.add(order.laundryShop.ownerId);
      if (status === "CANCELLED" && updated.deliveryAssignment) recipients.add(updated.deliveryAssignment.driverId);
      if (status === "READY_FOR_DELIVERY" && updated.deliveryAssignment) recipients.add(updated.deliveryAssignment.driverId);
      await tx.notification.createMany({
        data: Array.from(recipients, userId => ({
          userId, title: "Order Status Updated", message: `Order #${order.id} is now ${status}.`, type: "ORDER_STATUS",
        })),
      });
      return updated;
    });
    res.json({ message: "Order status updated successfully", order: bookedOrder(updatedOrder) });
  } catch (error) {
    if (error.code === "P2025") return res.status(409).json({ message: "Order status has changed" });
    throw error;
  }
};
