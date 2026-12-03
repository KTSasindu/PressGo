import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export const prismaConfig = defineConfig({
  schema: "prisma/schema.prisma",
  datasource: {
    url: process.env.DIRECT_DATABASE_URL || env("DATABASE_URL"),
  },
  migrations: {
    path: "prisma/migrations",
    seed: "node prisma/seed.js",
  },
});

export default prismaConfig;
