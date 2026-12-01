import jwt from "jsonwebtoken";

export const createAuthToken = (payload) =>
  jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "1h" });
