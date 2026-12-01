// Run before any ESM config import. An accidental real Prisma query fails closed.
process.env.DATABASE_URL = "postgresql://127.0.0.1:1/pressgo_test";
process.env.JWT_SECRET = require("node:crypto").randomBytes(32).toString("hex");
