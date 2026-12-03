import { z } from "zod";

export const createServiceSchema = z.object({
  laundryShopId: z.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  price: z.number().positive().max(1000000).multipleOf(0.01, "Price can have at most 2 decimal places"),
  unitType: z.enum(["KG", "ITEM"]),
  estimatedTime: z.string().trim().max(50).optional(),
});

export const updateServiceSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).optional(),
  price: z.number().positive().max(1000000).multipleOf(0.01, "Price can have at most 2 decimal places").optional(),
  unitType: z.enum(["KG", "ITEM"]).optional(),
  estimatedTime: z.string().trim().max(50).optional(),
  isActive: z.boolean().optional(),
});