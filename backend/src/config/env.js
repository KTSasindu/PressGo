import "dotenv/config";

const getRequiredEnv = (name) => {
  const value = process.env[name];

  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }

  return value;
};

const config = {
  databaseUrl: getRequiredEnv("DATABASE_URL"),
  jwtSecret: getRequiredEnv("JWT_SECRET"),
  port: Number(process.env.PORT || 5050),
  nodeEnv: process.env.NODE_ENV || "development",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
};

if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
  throw new Error("PORT must be a valid TCP port");
}
if (config.nodeEnv === "production") {
  if (config.jwtSecret.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters in production");
  const origin = new URL(getRequiredEnv("FRONTEND_URL"));
  if (origin.protocol !== "https:" || origin.origin !== config.frontendUrl) {
    throw new Error("FRONTEND_URL must be an HTTPS origin in production");
  }
}

export default config;
