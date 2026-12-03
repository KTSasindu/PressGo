import { lockAccounts } from "../queries/lockedAccounts.js";
import prisma from "../config/prisma.js";

const userSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
  updatedAt: true,
};

export const getDashboardStats = async (req, res) => {
  try {
    const [
      totalUsers,
      totalCustomers,
      totalLaundryOwners,
      totalShops,
      activeShops,
      totalOrders,
      pendingOrders,
      completedOrders,
      totalPayments,
      paidPayments,
      pendingPayments,
      failedPayments,
      reviews,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { role: "CUSTOMER" } }),
      prisma.user.count({ where: { role: "LAUNDRY_OWNER" } }),
      prisma.laundryShop.count(),
      prisma.laundryShop.count({ where: { status: "ACTIVE" } }),
      prisma.order.count(),
      prisma.order.count({ where: { status: "PENDING" } }),
      prisma.order.count({ where: { status: "COMPLETED" } }),
      prisma.payment.count(),
      prisma.payment.count({ where: { status: "PAID" } }),
      prisma.payment.count({ where: { status: "PENDING" } }),
      prisma.payment.count({ where: { status: "FAILED" } }),
      prisma.review.findMany({
        where: { isHidden: false },
        select: { rating: true },
      }),
    ]);

    const averageRating =
      reviews.length === 0
        ? 0
        : reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;

    const totalRevenueResult = await prisma.payment.aggregate({
      where: { status: "PAID" },
      _sum: { amount: true },
    });

    const platformRevenueResult = await prisma.commission.aggregate({
      where: { order: { paymentStatus: "PAID" } },
      _sum: {
        platformAmount: true,
      },
    });

    const laundryRevenueResult = await prisma.commission.aggregate({
      where: { order: { paymentStatus: "PAID" } },
      _sum: {
        laundryShopAmount: true,
      },
    });

    res.json({
      stats: {
        totalUsers,
        totalCustomers,
        totalLaundryOwners,
        totalShops,
        activeShops,
        totalOrders,
        pendingOrders,
        completedOrders,
        totalPayments,
        paidPayments,
        pendingPayments,
        failedPayments,
        totalRevenue: totalRevenueResult._sum.amount || 0,
        platformRevenue: platformRevenueResult._sum.platformAmount || 0,
        laundryRevenue: laundryRevenueResult._sum.laundryShopAmount || 0,
        averageRating: Number(averageRating.toFixed(2)),
      },
    });
  } catch (error) {
    console.error("Dashboard stats error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const getRecentOrders = async (req, res) => {
  try {
    const orders = await prisma.order.findMany({
      take: 10,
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
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ orders });
  } catch (error) {
    console.error("Recent orders error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

const ROLES = ["CUSTOMER", "LAUNDRY_OWNER", "DRIVER", "ADMIN"];

export const getAllUsers = async (req, res) => {
  const { role } = req.query;
  if (role !== undefined && !ROLES.includes(role)) {
    return res.status(400).json({ message: `role must be one of ${ROLES.join(", ")}` });
  }
  try {
    const users = await prisma.user.findMany({
      where: role ? { role } : undefined,
      select: userSelect,
      orderBy: {
        createdAt: "desc",
      },
    });

    res.json({ users });
  } catch (error) {
    console.error("Get users error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

export const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await prisma.user.findUnique({
      where: { id: Number(id) },
      select: userSelect,
    });

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    res.json({ user });
  } catch (error) {
    console.error("Get user error:", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
};

async function roleChangeConflict(tx, user) {
  if (user.role === "LAUNDRY_OWNER" && await tx.laundryShop.count({ where: { ownerId: user.id } })) {
    return "This user still owns a laundry shop.";
  }
  const closed = ["COMPLETED", "CANCELLED", "REJECTED"];
  if (user.role === "CUSTOMER" && await tx.order.count({ where: { customerId: user.id, status: { notIn: closed } } })) {
    return "Complete or cancel this customer's open orders before changing their role.";
  }
  if (user.role === "DRIVER" && await tx.deliveryAssignment.count({
    where: { driverId: user.id, deliveredAt: null, order: { status: { notIn: ["DELIVERED", ...closed] } } },
  })) {
    return "This driver has active deliveries. Finish them before changing their role.";
  }
}

async function changeAccount(req, res, remove) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) return res.status(400).json({ message: "Invalid user ID" });
  if (id === req.user.id && (remove || req.body.role !== "ADMIN")) {
    return res.status(400).json({ message: remove ? "You cannot delete your own account" : "You cannot remove your own administrator role" });
  }
  try {
    const result = await prisma.$transaction(async tx => {
      const accounts = await lockAccounts(tx, req.user.id, id);
      const actor = accounts.find(row => row.id === req.user.id);
      if (actor?.role !== "ADMIN" || actor.sessionVersion !== req.user.sessionVersion) {
        return { status: 401, message: "Please sign in again" };
      }
      const target = accounts.find(row => row.id === id);
      if (!target) return { status: 404, message: "User not found" };
      if (remove) {
        await tx.user.delete({ where: { id } });
        return { message: "User deleted successfully" };
      }

      const role = req.body.role;
      if (role === target.role) {
        const user = await tx.user.findUniqueOrThrow({ where: { id }, select: userSelect });
        return { message: "User role is unchanged", user };
      }
      const conflict = await roleChangeConflict(tx, target);
      if (conflict) return { status: 409, message: conflict };
      const user = await tx.user.update({
        where: { id }, data: { role, sessionVersion: { increment: 1 } }, select: userSelect,
      });
      return { message: "User role updated successfully", user };
    });
    const { status = 200, ...body } = result;
    res.status(status).json(body);
  } catch (error) {
    if (["P2003", "P2014"].includes(error.code)) {
      return res.status(400).json({ message: "User cannot be deleted because related records exist" });
    }
    console.error("Account update failed", error.code ?? error.name);
    res.status(500).json({ message: "Server error" });
  }
}

export const updateUserRole = (req, res) => changeAccount(req, res, false);
export const deleteUser = (req, res) => changeAccount(req, res, true);
