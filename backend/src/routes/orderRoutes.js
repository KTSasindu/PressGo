import express from "express";
import {
  createOrder,
  getMyOrders,
  getLaundryOwnerOrders,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
} from "../controllers/orderController.js";

import authMiddleware from "../middlewares/authMiddleware.js";
import { allowRoles } from "../middlewares/roleMiddleware.js";
import { validate } from "../middlewares/validateMiddleware.js";
import {
  createOrderSchema,
  updateOrderStatusSchema,
} from "../validations/orderValidation.js";

const router = express.Router();

/**
 * @swagger
 * tags:
 *   name: Orders
 *   description: Laundry order management APIs
 */

/**
 * @swagger
 * /api/orders:
 *   post:
 *     summary: Create a laundry order
 *     description: Customer creates a new laundry order.
 *     tags:
 *       - Orders
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - laundryShopId
 *               - pickupAddress
 *               - pickupDate
 *               - items
 *             properties:
 *               laundryShopId:
 *                 type: integer
 *                 example: 1
 *               pickupAddress:
 *                 type: string
 *                 example: "No 25, Peradeniya Road, Kandy"
 *               requestId:
 *                 type: string
 *                 pattern: '^[0-9a-f]{32}$'
 *                 description: Optional customer-scoped key. Reuse for retries of the same booking.
 *               pickupDate:
 *                 description: Future pickup time in UTC
 *                 type: string
 *                 format: date-time
 *               items:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     serviceId:
 *                       type: integer
 *                       example: 1
 *                     quantity:
 *                       description: Positive weight in kg or a whole number of items.
 *                       type: number
 *                       example: 2
 *     responses:
 *       200:
 *         description: Previous booking returned for this retry
 *       201:
 *         description: Order created successfully
 *       409:
 *         description: Booking request ID already used with different details
 *       400:
 *         description: Validation failed
 *       401:
 *         description: Unauthorized
 */

router.post(
  "/",
  authMiddleware,
  allowRoles("CUSTOMER"),
  validate(createOrderSchema),
  createOrder
);

/**
 * @swagger
 * /api/orders/my-orders:
 *   get:
 *     summary: Get logged-in customer orders
 *     description: Each order includes its payment record or null. Order items describe the booked service and its unit price.
 *     tags:
 *       - Orders
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Orders fetched successfully
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/my-orders",
  authMiddleware,
  allowRoles("CUSTOMER"),
  getMyOrders
);

/**
 * @swagger
 * /api/orders/owner/orders:
 *   get:
 *     summary: Get orders for the logged-in laundry owner
 *     tags:
 *       - Orders
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: shopId
 *         schema: { type: integer, minimum: 1 }
 *         description: Owned shop ID. Defaults to the first owned shop.
 *     responses:
 *       200:
 *         description: Orders fetched successfully
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/owner/orders",
  authMiddleware,
  allowRoles("LAUNDRY_OWNER"),
  getLaundryOwnerOrders
);

/**
 * @swagger
 * /api/orders/admin/all:
 *   get:
 *     summary: Get all orders (Admin only)
 *     tags:
 *       - Orders
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: dispatchable
 *         required: false
 *         description: When true, return only in-progress orders that have no delivery assignment yet.
 *         schema:
 *           type: string
 *           enum: ["true"]
 *     responses:
 *       200:
 *         description: Orders fetched successfully
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/admin/all",
  authMiddleware,
  allowRoles("ADMIN"),
  getAllOrders
);

/**
 * @swagger
 * /api/orders/{id}:
 *   get:
 *     summary: Get order by ID
 *     tags:
 *       - Orders
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Order fetched successfully
 *       401:
 *         description: Unauthorized
 */

router.get(
  "/:id",
  authMiddleware,
  allowRoles("CUSTOMER", "LAUNDRY_OWNER", "ADMIN"),
  getOrderById
);

/**
 * @swagger
 * /api/orders/{id}/status:
 *   patch:
 *     summary: Update order status
 *     description: Customers may cancel their own pending or accepted order. Owners and admins can accept, reject or cancel pending orders, cancel accepted orders, start washing after pickup, mark washing ready and complete delivered orders. Driver actions use delivery-assignment routes.
 *     tags:
 *       - Orders
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Order ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum:
 *                   - PENDING
 *                   - ACCEPTED_BY_LAUNDRY
 *                   - PICKED_UP
 *                   - WASHING
 *                   - READY_FOR_DELIVERY
 *                   - DELIVERED
 *                   - COMPLETED
 *                   - CANCELLED
 *                   - REJECTED
 *                 example: WASHING
 *               note:
 *                 type: string
 *                 example: Laundry process started
 *     responses:
 *       200:
 *         description: Order status updated successfully
 *       400:
 *         description: Validation failed or invalid order status
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Order not found
 */
router.patch(
  "/:id/status",
  authMiddleware,
  allowRoles("CUSTOMER", "LAUNDRY_OWNER", "ADMIN"),
  validate(updateOrderStatusSchema),
  updateOrderStatus
);

export default router;