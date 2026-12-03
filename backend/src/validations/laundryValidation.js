import { z } from "zod";

export const createLaundrySchema = z.object({
  ownerId: z.number().int().positive(),
  name: z.string().trim().min(2).max(120),
  address: z.string().trim().min(3).max(300),
  phone: z.string().trim().min(7).max(25),
  openTime: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/, "Use 24-hour HH:MM time").optional(),
  closeTime: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/, "Use 24-hour HH:MM time").optional(),
});

export const updateLaundrySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  address: z.string().trim().min(3).max(300).optional(),
  phone: z.string().trim().min(7).max(25).optional(),
  openTime: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/, "Use 24-hour HH:MM time").optional(),
  closeTime: z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/, "Use 24-hour HH:MM time").optional(),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
});