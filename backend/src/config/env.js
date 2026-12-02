import "dotenv/config";
import { isIP } from "node:net";

const getRequiredEnv = (name) => {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
};

function trustedNetworks(value) {
  if (!value?.trim()) return [];
  const networks = value.split(",").map(item => item.trim());
  for (const network of networks) {
    const [address, prefix, ...extra] = network.split("/");
    const family = isIP(address);
    if (!family || extra.length || (prefix !== undefined &&
        (!/^[1-9]\d*$/.test(prefix) || Number(prefix) > (family === 4 ? 32 : 128)))) {
      throw new Error("TRUSTED_PROXY_CIDRS must list trusted proxy IP addresses or CIDR ranges");
    }
  }
  return networks;
}

const config = {
  trustedProxyCidrs: trustedNetworks(process.env.TRUSTED_PROXY_CIDRS),
  databaseUrl: getRequiredEnv("DATABASE_URL"),
  jwtSecret: getRequiredEnv("JWT_SECRET"),
  port: Number(process.env.PORT || 5050),
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
};

if (!["development", "test", "production"].includes(config.nodeEnv)) {
  throw new Error("NODE_ENV must be development, test or production");
}
if (!URL.canParse(config.databaseUrl) || !["postgres:", "postgresql:"].includes(new URL(config.databaseUrl).protocol)) {
  throw new Error("DATABASE_URL must be a PostgreSQL connection URL");
}
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}
if (config.nodeEnv === "production") {
  if (config.jwtSecret.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters in production");
  const value = getRequiredEnv("FRONTEND_URL");
  const origin = URL.canParse(value) ? new URL(value) : null;
  if (origin?.protocol !== "https:" || origin.origin !== config.frontendUrl) {
    throw new Error("FRONTEND_URL must be an HTTPS origin in production");
  }
}

export default config;
