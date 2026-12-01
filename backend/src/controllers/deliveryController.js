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

    const driver = await prisma.user.findUnique({
      where: { id: Number(driverId) },
    });

    if (!driver || driver.role !== "DRIVER") {
      return res.status(400).json({
        message: "Selected user must be a valid DRIVER",
      });
    }

    if (!["ACCEPTED_BY_LAUNDRY", "PICKED_UP", "WASHING", "READY_FOR_DELIVERY"].includes(order.status)) {
      return res.status(409).json({ message: "Order is not eligible for dispatch" });
    }
    const [updated] = await prisma.$transaction([
      prisma.order.update({
        where: { id: order.id, status: order.status, deliveryAssignment: null },
        data: { deliveryAssignment: { create: { driverId: driver.id, pickupNote, deliveryNote } } },
        include: { deliveryAssignment: { include: {
          order: true,
          driver: { select: { id: true, name: true, email: true, phone: true, role: true } },
        } } },
      }),
      prisma.notification.createMany({ data: [
        { userId: driver.id, title: "New Delivery Assigned", message: `You have been assigned order #${order.id}.`, type: "DELIVERY_ASSIGNMENT" },
        { userId: order.customerId, title: "Driver Assigned", message: `A driver has been assigned to order #${order.id}.`, type: "DELIVERY_ASSIGNMENT" },
      ] }),
    ]);
    const assignment = updated.deliveryAssignment;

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

    res.json({ deliveries });
  } catch (error) {
    console.error("Get my deliveries error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const markPickedUp = async (req, res) => {
  try {
    const { id } = req.params;

    const assignment = await prisma.deliveryAssignment.findUnique({
      where: { id: Number(id) },
    });

    if (!assignment) {
      return res.status(404).json({
        message: "Delivery assignment not found",
      });
    }

    if (assignment.driverId !== req.user.id) {
      return res.status(403).json({
        message: "You can only update your own delivery assignment",
      });
    }

    const updatedAssignment = await prisma.deliveryAssignment.update({
      where: { id: assignment.id, driverId: req.user.id, pickedUpAt: null },
      data: {
        pickedUpAt: new Date(),
        order: {
          update: {
            where: { status: "ACCEPTED_BY_LAUNDRY" },
            data: {
              status: "PICKED_UP",
              statusHistory: {
                create: {
                  status: "PICKED_UP",
                  note: "Order picked up by driver",
                  changedBy: req.user.id,
                },
              },
            },
          },
        },
      },
      include: {
        order: true,
      },
    });

    res.json({
      message: "Order marked as picked up",
      assignment: updatedAssignment,
    });
  } catch (error) {
    if (error.code === "P2025") return res.status(409).json({ message: "Pickup requires an accepted order awaiting collection" });
    res.status(500).json({ message: "Server error" });
  }
};

export const markDelivered = async (req, res) => {
  try {
    const { id } = req.params;
    const { deliveryNote } = req.body;

    const assignment = await prisma.deliveryAssignment.findUnique({
      where: { id: Number(id) },
    });

    if (!assignment) {
      return res.status(404).json({
        message: "Delivery assignment not found",
      });
    }

    if (assignment.driverId !== req.user.id) {
      return res.status(403).json({
        message: "You can only update your own delivery assignment",
      });
    }

    const updatedAssignment = await prisma.deliveryAssignment.update({
      where: { id: assignment.id, driverId: req.user.id, deliveredAt: null },
      data: {
        deliveredAt: new Date(),
        deliveryNote,
        order: {
          update: {
            where: { status: "READY_FOR_DELIVERY" },
            data: {
              status: "DELIVERED",
              statusHistory: {
                create: {
                  status: "DELIVERED",
                  note: deliveryNote || "Order delivered by driver",
                  changedBy: req.user.id,
                },
              },
            },
          },
        },
      },
      include: {
        order: true,
      },
    });

    res.json({
      message: "Order marked as delivered",
      assignment: updatedAssignment,
    });
  } catch (error) {
    if (error.code === "P2025") return res.status(409).json({ message: "The order must be ready for delivery" });
    res.status(500).json({ message: "Server error" });
  }
};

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