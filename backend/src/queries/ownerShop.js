import prisma from "../config/prisma.js";

// Older clients omit shopId and receive their first shop in stable ID order.
export const findOwnerShop = (req, include) => {
  const value = req.query.shopId;
  if (value !== undefined && (typeof value !== "string" || !/^[1-9]\d*$/.test(value) || Number(value) > 2147483647)) {
    return null;
  }
  return prisma.laundryShop.findFirst({
    where: { ownerId: req.user.id, ...(value ? { id: Number(value) } : {}) },
    orderBy: { id: "asc" },
    include,
  });
};
