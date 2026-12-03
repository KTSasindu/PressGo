import { z } from "zod";

// Emails are compared case-insensitively (the column is CITEXT); new accounts are stored in lowercase.
const email = z.string().trim().toLowerCase().max(254).email("Invalid email address");

const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .regex(/[A-Z]/, "Password must include at least one uppercase letter")
  .regex(/[a-z]/, "Password must include at least one lowercase letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .refine(value => Buffer.byteLength(value, "utf8") <= 72, "Password must fit within 72 UTF-8 bytes");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email,
  phone: z.string().trim().max(25).optional(),
  password: newPassword,
  role: z.literal("CUSTOMER").optional(),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Password is required").max(200),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^(?=(?:\D*\d){7})[+0-9() -]{7,25}$/, "Enter a valid contact number").nullable(),
}).strict();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(200),
  newPassword,
}).strict().refine(value => value.currentPassword !== value.newPassword, {
  message: "Choose a password different from the current one", path: ["newPassword"],
});
