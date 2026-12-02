import { lockAccounts } from "../queries/lockedAccounts.js";
import { findOwnerShop } from "../queries/ownerShop.js";
import { Prisma } from "@prisma/client";
import prisma from "../config/prisma.js";

export const createOrder = async (req, res) => {
  try {
    const { laundryShopId, pickupAddress, pickupDate, items } = req.body;

    if (!laundryShopId || !pickupAddress || !pickupDate || !items || items.length === 0) {
      return res.status(400).json({
        message: "laundryShopId, pickupAddress, pickupDate and items are required",
      });
    }

    const shop = await prisma.laundryShop.findUnique({
      where: { id: Number(laundryShopId) },
    });

    if (!shop || shop.status !== "ACTIVE") {
      return res.status(404).json({
        message: "Active laundry shop not found",
      });
    }

    let totalAmount = new Prisma.Decimal(0);
    const orderItemsData = [];

    for (const item of items) {
      const service = await prisma.service.findUnique({
        where: { id: Number(item.serviceId) },
      });

      if (!service || service.laundryShopId !== Number(laundryShopId)) {
        return res.status(400).json({
          message: `Invalid service selected: ${item.serviceId}`,
        });
      }

      const quantity = Number(item.quantity);
      const price = service.price;
      totalAmount = totalAmount.plus(new Prisma.Decimal(service.price).times(quantity));

      orderItemsData.push({
        serviceId: service.id,
        quantity,
        price,
      });
    }

    const order = await prisma.$transaction(async tx => {
      const [customer] = await lockAccounts(tx, req.user.id);
      if (customer?.role !== "CUSTOMER" || customer.sessionVersion !== req.user.sessionVersion) return null;
      const created = await tx.order.create({
        data: {
          customerId: req.user.id,
          laundryShopId: Number(laundryShopId),
          pickupAddress,
          pickupDate: new Date(pickupDate),
          totalAmount,
          items: { create: orderItemsData },
          statusHistory: {
            create: { status: "PENDING", note: "Order created by customer", changedBy: req.user.id },
          },
        },
        include: {
          items: {
            include: {
              service: true,
            },
          },
          laundryShop: true,
          statusHistory: true,
        },
      });
      await tx.notification.create({ data: {
        userId: shop.ownerId, title: "New laundry order", message: `Order #${created.id} is awaiting acceptance.`, type: "ORDER_STATUS",
      } });
      return created;
    });

    if (!order) return res.status(401).json({ message: "Please sign in again" });
    res.status(201).json({
      message: "Order created successfully",
      order,
    });
  } catch (error) {
    console.error("Create order error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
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

    res.json({ orders });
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

    res.json({ orders });
  } catch (error) {
    console.error("Get owner orders error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const getAllOrders = async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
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

    res.json({ orders });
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

    res.json({ order });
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
    res.json({ message: "Order status updated successfully", order: updatedOrder });
  } catch (error) {
    if (error.code === "P2025") return res.status(409).json({ message: "Order status has changed" });
    throw error;
  }
};
