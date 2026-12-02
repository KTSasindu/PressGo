import express from "express";
import { registerUser, loginUser, getProfile, updateProfile } from "../controllers/authController.js";
import { validate } from "../middlewares/validateMiddleware.js";
import authMiddleware from "../middlewares/authMiddleware.js";
import { registerSchema, loginSchema, profileSchema } from "../validations/authValidation.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Authentication
 *   description: User registration and login APIs
 */

/**
 * @swagger
 * /api/auth/register:
 *   post:
 *     summary: Register a new PressGo user
 *     description: Creates a new user account. If role is omitted, the backend defaults to CUSTOMER.
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - name
 *               - email
 *               - password
 *             properties:
 *               name:
 *                 type: string
 *                 example: Kithsiri
 *               email:
 *                 type: string
 *                 example: kithsiri@pressgo.com
 *               phone:
 *                 type: string
 *                 example: "0771234567"
 *               password:
 *                 type: string
 *                 format: password
 *                 minLength: 8
 *                 description: Include uppercase, lowercase and a number. Maximum 72 UTF-8 bytes.
 *               role:
 *                 type: string
 *                 enum: [CUSTOMER]
 *                 example: CUSTOMER
 *     responses:
 *       201:
 *         description: User registered successfully
 *       400:
 *         description: Validation error or user already exists
 *       500:
 *         description: Server error
 */
router.post("/register", validate(registerSchema), registerUser);

/**
 * @swagger
 * /api/auth/login:
 *   post:
 *     summary: Login a PressGo user
 *     description: Authenticates a user and returns a JWT token used for protected API routes.
 *     tags:
 *       - Authentication
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - email
 *               - password
 *             properties:
 *               email:
 *                 type: string
 *                 example: kithsiri@pressgo.com
 *               password:
 *                 type: string
 *                 format: password
 *     responses:
 *       200:
 *         description: Login successful
 *       400:
 *         description: Invalid credentials or validation error
 *       500:
 *         description: Server error
 */
router.post("/login", validate(loginSchema), loginUser);

/**
 * @swagger
 * /api/auth/me:
 *   get:
 *     summary: Get the signed-in user's contact details
 *     security: [{ bearerAuth: [] }]
 *     responses:
 *       200: { description: Profile in the user property }
 *   patch:
 *     summary: Update the signed-in user's contact details
 *     security: [{ bearerAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, phone]
 *             additionalProperties: false
 *             properties:
 *               name: { type: string, minLength: 2, maxLength: 100 }
 *               phone: { type: string, nullable: true }
 *     responses:
 *       200: { description: Updated profile in the user property }
 */
router.get("/me", authMiddleware, getProfile);
router.patch("/me", authMiddleware, validate(profileSchema), updateProfile);
export default router;