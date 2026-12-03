import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import config from "../config/env.js";
import prisma from "../config/prisma.js";

const sanitizeUser = (user) => {
  const { password, sessionVersion, ...safeUser } = user;
  return safeUser;
};

const profileFields = { id: true, name: true, email: true, phone: true, role: true };

export const getProfile = async (req, res) => {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user.id }, select: profileFields });
  res.json({ user });
};

export const updateProfile = async (req, res) => {
  const user = await prisma.user.update({
    where: { id: req.user.id }, data: req.body, select: profileFields,
  });
  res.json({ user });
};

const signToken = (user) => jwt.sign(
  { id: user.id, role: user.role, version: user.sessionVersion },
  config.jwtSecret,
  { expiresIn: "7d" }
);

// Changing the password signs out every other device and returns a fresh token for this one.
export const changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const account = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!account || !(await bcrypt.compare(currentPassword, account.password))) {
    return res.status(400).json({ message: "Current password is incorrect" });
  }
  const password = await bcrypt.hash(newPassword, 10);
  try {
    const user = await prisma.user.update({
      where: { id: account.id, sessionVersion: req.user.sessionVersion },
      data: { password, sessionVersion: { increment: 1 } },
    });
    res.json({ message: "Password changed. Other devices have been signed out.", token: signToken(user), user: sanitizeUser(user) });
  } catch (error) {
    if (error.code === "P2025") return res.status(401).json({ message: "Please sign in again" });
    throw error;
  }
};

// Revokes every token issued to this account, including the one used for this request.
export const signOutEverywhere = async (req, res) => {
  await prisma.user.update({
    where: { id: req.user.id },
    data: { sessionVersion: { increment: 1 } },
    select: { id: true },
  });
  res.json({ message: "Signed out of all devices" });
};

export const registerUser = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    const existingUser = await prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      return res.status(400).json({
        message: "User already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone,
        password: hashedPassword,
        role: "CUSTOMER",
      },
    });

    res.status(201).json({
      message: "User registered successfully",
      user: sanitizeUser(user),
    });
  } catch (error) {
    if (error.code === "P2002") return res.status(400).json({ message: "User already exists" });
    console.error("Authentication error", error.code ?? error.name);

    res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      return res.status(400).json({
        message: "Invalid credentials",
      });
    }

    const isMatch = await bcrypt.compare(
      password,
      user.password
    );

    if (!isMatch) {
      return res.status(400).json({
        message: "Invalid credentials",
      });
    }

    const token = signToken(user);

    res.json({
      message: "Login successful",
      token,
      user: sanitizeUser(user),
    });
  } catch (error) {
    console.error("Authentication error", error.code ?? error.name);

    res.status(500).json({
      message: "Internal server error",
    });
  }
};
