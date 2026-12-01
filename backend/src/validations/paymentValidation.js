import { z } from "zod";

export const createPaymentSchema = z.object({
  orderId: z.number().int().positive(),
  method: z.string().min(2),
  amount: z.union([z.number().positive(), z.string().max(80).regex(/^\d+(?:\.\d+)?$/).refine(value => /[1-9]/.test(value))]),
  status: z.enum(["PENDING", "PAID", "FAILED", "REFUNDED"]).optional(),
});

export const updatePaymentStatusSchema = z.object({
  status: z.enum(["PENDING", "PAID", "FAILED", "REFUNDED"]),
});