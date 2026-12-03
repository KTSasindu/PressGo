import { z } from "zod";

export const assignDriverSchema = z.object({
  orderId: z.number().int().positive(),
  driverId: z.number().int().positive(),
  pickupNote: z.string().trim().max(500).optional(),
  deliveryNote: z.string().trim().max(500).optional(),
});

export const markDeliveredSchema = z.object({
  deliveryNote: z.string().trim().max(500).optional(),
});