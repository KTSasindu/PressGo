import bcrypt from "bcryptjs";
import prisma from "../src/config/prisma.js";
import { registerSchema } from "../src/validations/authValidation.js";

const input = registerSchema.safeParse({
  name: process.env.PRESSGO_ADMIN_NAME?.trim(),
  email: process.env.PRESSGO_ADMIN_EMAIL?.trim(),
  password: process.env.PRESSGO_ADMIN_PASSWORD,
});

try {
  if (!input.success) {
    console.error("Supply PRESSGO_ADMIN_NAME, PRESSGO_ADMIN_EMAIL and a password meeting the registration policy.");
    process.exitCode = 1;
  } else {
    const { name, email, password } = input.data;
    const hash = await bcrypt.hash(password, 10);
    const created = await prisma.$transaction(async tx => {
      // Two release operators may invoke this command at the same time.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(4502302)`;
      if (await tx.user.count({ where: { role: "ADMIN" } })) return false;
      await tx.user.create({ data: { name, email, password: hash, role: "ADMIN" }, select: { id: true } });
      return true;
    });
    console.log(created ? "First administrator created." : "An administrator already exists. No account changes made.");
  }
} catch (error) {
  console.error(error.code === "P2002"
    ? "That email belongs to an existing account. Supply an unused administrator email."
    : "Unable to initialize the administrator. Verify database connectivity and migrations.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
