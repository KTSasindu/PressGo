import { useEffect, useState } from "react";
import apiClient from "../api/apiClient.js";
import { getApiErrorMessage } from "../utils/apiError.js";

export default function ShopReviews({ shopId }) {
  const [reviews, setReviews] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get(`/reviews/shop/${shopId}`, { signal: controller.signal })
      .then(({ data }) => setReviews(data.reviews))
      .catch(err => { if (!controller.signal.aborted) setError(getApiErrorMessage(err, "Unable to load reviews.")); });
    return () => controller.abort();
  }, [shopId]);
  return <section className="panel space-y-4 p-6">
    <h2 className="text-2xl font-semibold">Customer reviews</h2>
    {error && <p role="alert">{error}</p>}
    {!reviews && !error && <p role="status">Loading reviews…</p>}
    {reviews?.length === 0 && <p>No published reviews yet.</p>}
    {reviews?.map(review => <article key={review.id} className="border-t border-white/10 pt-3">
      <h3>{review.order.customer.name} · {review.rating}/5</h3>
      {review.comment && <p className="mt-1 text-slate-300">{review.comment}</p>}
    </article>)}
  </section>;
}
