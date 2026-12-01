import { useEffect, useState } from "react";
import apiClient from "../../api/apiClient.js";
import { getApiErrorMessage } from "../../utils/apiError.js";

export default function ReviewManagementPage() {
  const [reviews, setReviews] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get("/reviews/admin/all", { signal: controller.signal })
      .then(({ data }) => setReviews(data.reviews))
      .catch(err => { if (!controller.signal.aborted) setError(getApiErrorMessage(err, "Unable to load reviews.")); });
    return () => controller.abort();
  }, []);
  async function change(review) {
    setBusy(review.id);
    setError("");
    try {
      const { data } = await apiClient.patch(`/reviews/${review.id}/visibility`, { isHidden: !review.isHidden });
      setReviews(rows => rows.map(row => row.id === review.id ? { ...row, isHidden: data.review.isHidden } : row));
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to update review."));
    } finally {
      setBusy(null);
    }
  }
  return <section className="space-y-4">
    <h1 className="text-3xl font-semibold">Review moderation</h1>
    {error && <p role="alert" className="text-red-200">{error}</p>}
    {!reviews && !error && <p role="status">Loading reviews…</p>}
    {reviews?.length === 0 && <p className="empty-state">No reviews yet.</p>}
    {reviews?.map(review => <article key={review.id} className="panel space-y-3 p-5">
      <h2 className="text-xl">{review.order.laundryShop.name} · {review.rating}/5</h2>
      <p>Order #{review.orderId} · {review.order.customer.name} · {review.isHidden ? "Hidden" : "Public"}</p>
      {review.comment && <p>{review.comment}</p>}
      <button className="btn-secondary" disabled={busy !== null} onClick={() => change(review)}>{review.isHidden ? "Restore review" : "Hide review"}</button>
    </article>)}
  </section>;
}
