import { z } from "zod";

export const createOrderSchema = z.object({
  requestId: z.string().regex(/^[0-9a-f]{32}$/, "Invalid booking request ID").optional(),
  laundryShopId: z.number().int().positive(),
  pickupAddress: z.string().trim().min(3).max(300),
  pickupDate: z.string().datetime(),
  items: z.array(
    z.object({
      serviceId: z.number().int().positive(),
      // Weight services use 0.5 kg steps; item services must be whole (checked against the catalog).
      quantity: z.number()
        .min(0.5, "Quantity must be at least 0.5")
        .max(100, "Quantity cannot exceed 100")
        .multipleOf(0.5, "Quantity must be in steps of 0.5"),
    })
  ).min(1).max(20),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    "PENDING",
    "ACCEPTED_BY_LAUNDRY",
    "PICKED_UP",
    "WASHING",
    "READY_FOR_DELIVERY",
    "DELIVERED",
    "COMPLETED",
    "CANCELLED",
    "REJECTED",
  ]),
  note: z.string().trim().max(500).optional(),
});
