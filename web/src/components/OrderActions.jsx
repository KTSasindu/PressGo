import { useState } from "react";
import apiClient from "../api/apiClient.js";
import { getApiErrorMessage } from "../utils/apiError.js";

export default function OrderActions({ order, role, onRefresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const canCancel = role === "CUSTOMER" && ["PENDING", "ACCEPTED_BY_LAUNDRY"].includes(order.status);
  const operator = ["ADMIN", "LAUNDRY_OWNER"].includes(role);
  const openForPayment = !["CANCELLED", "REJECTED"].includes(order.status);
  const paid = order.payment?.status === "PAID";
  const canRecord = operator && openForPayment && (!order.payment || ["PENDING", "FAILED"].includes(order.payment.status));
  const canRefund = operator && paid;

  async function apply(label, confirmation, write) {
    if (!window.confirm(confirmation)) return;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await write();
      setSuccess(label);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to update order."));
    } finally {
      setBusy(false);
      onRefresh();
    }
  }

  const record = () => order.payment
    ? apiClient.patch(`/payments/${order.payment.id}/status`, { status: "PAID" })
    : apiClient.post("/payments", { orderId: order.id, method: "CASH", amount: order.totalAmount, status: "PAID" });

  return <div className="mt-4 space-y-3">
    {canCancel && <button type="button" className="btn-secondary" disabled={busy} onClick={() => apply(
      "Order cancelled.", paid ? "Cancel this pickup? Contact the shop about returning the recorded payment." : "Cancel this pickup?",
      () => apiClient.patch(`/orders/${order.id}/status`, { status: "CANCELLED" })
    )}>Cancel pickup</button>}
    {canRecord && <button type="button" className="btn-primary" disabled={busy} onClick={() => apply(
      "Payment recorded.", `Confirm receipt of Rs. ${order.totalAmount} by ${order.payment?.method || "cash"}?`, record
    )}>{order.payment ? "Mark payment received" : "Record cash received"}</button>}
    {canRefund && <button type="button" className="btn-secondary" disabled={busy} onClick={() => apply(
      "Refund recorded.", `Confirm Rs. ${order.payment.amount} has already been returned to the customer?`,
      () => apiClient.patch(`/payments/${order.payment.id}/status`, { status: "REFUNDED" })
    )}>Record full refund</button>}
    {error && <p role="alert" className="text-red-200">{error}</p>}
    {success && <p role="status">{success}</p>}
  </div>;
}
