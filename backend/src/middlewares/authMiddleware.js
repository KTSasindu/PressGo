import jwt from "jsonwebtoken";
import config from "../config/env.js";
import prisma from "../config/prisma.js";

const authMiddleware = async (req, res, next) => {
  let decoded;
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Authentication token is required",
      });
    }

    const token = authHeader.split(" ")[1];

    if (!token) {
      return res.status(401).json({
        message: "Authentication token is required",
      });
    }

    decoded = jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
    if (!Number.isSafeInteger(decoded.version ?? 0) || (decoded.version ?? 0) < 0 || !Number.isSafeInteger(decoded.id) || !Number.isFinite(decoded.exp) ||
        !["ADMIN", "LAUNDRY_OWNER", "CUSTOMER", "DRIVER"].includes(decoded.role)) {
      return res.status(401).json({ message: "Authentication token is invalid" });
    }
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        message: "Authentication token has expired",
      });
    }

    return res.status(401).json({
      message: "Authentication token is invalid",
    });
  }
  const user = await prisma.user.findFirst({
    where: { id: decoded.id, role: decoded.role, sessionVersion: decoded.version ?? 0 },
    select: { id: true, role: true, sessionVersion: true },
  });
  if (!user) return res.status(401).json({ message: "Please sign in again" });
  req.user = user;
  next();
};

export default authMiddleware;
