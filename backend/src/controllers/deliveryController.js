import { bookedOrder } from "../queries/bookedService.js";
import { lockAccounts } from "../queries/lockedAccounts.js";
import prisma from "../config/prisma.js";

export const assignDriver = async (req, res) => {
  try {
    const { orderId, driverId, pickupNote, deliveryNote } = req.body;

    if (!orderId || !driverId) {
      return res.status(400).json({
        message: "orderId and driverId are required",
      });
    }

    const order = await prisma.order.findUnique({
      where: { id: Number(orderId) },
      include: { deliveryAssignment: true },
    });

    if (!order) {
      return res.status(404).json({
        message: "Order not found",
      });
    }

    if (order.deliveryAssignment) {
      return res.status(409).json({
        message: "Driver already assigned to this order",
      });
    }

    if (!["ACCEPTED_BY_LAUNDRY", "PICKED_UP", "WASHING", "READY_FOR_DELIVERY"].includes(order.status)) {
      return res.status(409).json({ message: "Order is not eligible for dispatch" });
    }
    const assignment = await prisma.$transaction(async tx => {
      const [driver] = await lockAccounts(tx, driverId);
      if (driver?.role !== "DRIVER") return null;
      const updated = await tx.order.update({
        where: { id: order.id, status: order.status, deliveryAssignment: null },
        data: { status: order.status, deliveryAssignment: { create: { driverId, pickupNote, deliveryNote } } },
        include: { deliveryAssignment: { include: {
          order: true,
          driver: { select: { id: true, name: true, email: true, phone: true, role: true } },
        } } },
      });
      await tx.notification.createMany({ data: [
        { userId: driverId, title: "New Delivery Assigned", message: `You have been assigned order #${order.id}.`, type: "DELIVERY_ASSIGNMENT" },
        { userId: order.customerId, title: "Driver Assigned", message: `A driver has been assigned to order #${order.id}.`, type: "DELIVERY_ASSIGNMENT" },
      ] });
      return updated.deliveryAssignment;
    });
    if (!assignment) return res.status(400).json({ message: "Selected user must be a valid DRIVER" });

    res.status(201).json({
      message: "Driver assigned successfully",
      assignment,
    });
  } catch (error) {
    if (["P2025", "P2002"].includes(error.code)) return res.status(409).json({ message: "Order is no longer available for dispatch" });
    res.status(500).json({ message: "Server error" });
  }
};

export const getMyDeliveries = async (req, res) => {
  try {
    const deliveries = await prisma.deliveryAssignment.findMany({
      where: {
        driverId: req.user.id,
      },
      include: {
        order: {
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                phone: true,
                email: true,
              },
            },
            laundryShop: true,
            items: {
              include: {
                service: true,
              },
            },
          },
        },
      },
      orderBy: {
        assignedAt: "desc",
      },
    });

    res.json({ deliveries: deliveries.map(row => ({ ...row, order: bookedOrder(row.order) })) });
  } catch (error) {
    console.error("Get my deliveries error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

async function advanceDelivery(req, res, expectedStatus, status, timestamps, note) {
  const id = Number(req.params.id);
  const assignment = await prisma.deliveryAssignment.findUnique({ where: { id } });
  if (!assignment) return res.status(404).json({ message: "Delivery assignment not found" });
  if (assignment.driverId !== req.user.id) {
    return res.status(403).json({ message: "You can only update your own delivery assignment" });
  }

  try {
    const updated = await prisma.$transaction(async tx => {
      const order = await tx.order.update({
        where: { id: assignment.orderId, status: expectedStatus },
        data: {
          status, statusHistory: { create: { status, note, changedBy: req.user.id } },
          deliveryAssignment: { update: {
            where: { id, driverId: req.user.id, ...(status === "PICKED_UP" ? { pickedUpAt: null } : { deliveredAt: null }) },
            data: timestamps,
          } },
        },
        include: {
          laundryShop: { select: { ownerId: true } },
          deliveryAssignment: { include: { order: true } },
        },
      });
      await tx.notification.createMany({ data: [order.customerId, order.laundryShop.ownerId].map(userId => ({
        userId, title: "Delivery update", message: `Order #${order.id} is now ${status}.`, type: "ORDER_STATUS",
      })) });
      return order.deliveryAssignment;
    });
    res.json({ message: status === "PICKED_UP" ? "Order marked as picked up" : "Order marked as delivered", assignment: updated });
  } catch (error) {
    if (error.code === "P2025") return res.status(409).json({ message: "Assignment or order status has changed" });
    throw error;
  }
}

export const markPickedUp = (req, res) => advanceDelivery(
  req, res, "ACCEPTED_BY_LAUNDRY", "PICKED_UP", { pickedUpAt: new Date() }, "Order picked up by driver"
);

export const markDelivered = (req, res) => advanceDelivery(
  req, res, "READY_FOR_DELIVERY", "DELIVERED", { deliveredAt: new Date(), deliveryNote: req.body.deliveryNote },
  req.body.deliveryNote || "Order delivered by driver"
);

export const getAllDeliveries = async (req, res) => {
  try {
    const deliveries = await prisma.deliveryAssignment.findMany({
      include: {
        driver: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
          },
        },
        order: {
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                phone: true,
              },
            },
            laundryShop: true,
          },
        },
      },
      orderBy: {
        assignedAt: "desc",
      },
    });

    res.json({ deliveries });
  } catch (error) {
    console.error("Get all deliveries error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};