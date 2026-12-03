import { pollWhileVisible } from "../../utils/polling.js";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import PageHero from "../../components/PageHero.jsx";
import apiClient from "../../api/apiClient.js";
import { getApiErrorMessage } from "../../utils/apiError.js";
import {
  formatRelativeTime,
  formatTimestamp,
} from "../../utils/dateHelpers.js";

const statusStyles = {
  PENDING: "border-amber-400/30 bg-amber-500/10 text-amber-200",
  ACCEPTED_BY_LAUNDRY: "border-sky-400/30 bg-sky-500/10 text-sky-200",
  PICKED_UP: "border-cyan-400/30 bg-cyan-500/10 text-cyan-200",
  WASHING: "border-indigo-400/30 bg-indigo-500/10 text-indigo-200",
  READY_FOR_DELIVERY: "border-violet-400/30 bg-violet-500/10 text-violet-200",
  DELIVERED: "border-teal-400/30 bg-teal-500/10 text-teal-200",
  COMPLETED: "border-lime-400/30 bg-lime-500/10 text-lime-200",
  CANCELLED: "border-red-400/30 bg-red-500/10 text-red-200",
  REJECTED: "border-rose-400/30 bg-rose-500/10 text-rose-200",
};

const getDeliveryState = (delivery) => {
  if (["CANCELLED", "REJECTED"].includes(delivery?.order?.status)) return "Cancelled";
  if (delivery?.deliveredAt || ["DELIVERED", "COMPLETED"].includes(delivery?.order?.status)) {
    return "Delivered";
  }

  if (delivery?.pickedUpAt) {
    return "In Delivery";
  }

  return "Pending Pickup";
};

const filterOptions = ["All", "Pending Pickup", "In Delivery", "Delivered"];

function DriverDashboard({ history = false }) {
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingDeliveryId, setUpdatingDeliveryId] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [activeFilter, setActiveFilter] = useState("All");
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [recentlyUpdatedMap, setRecentlyUpdatedMap] = useState({});

  const fetchDeliveries = async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      }

      setError("");
      const response = await apiClient.get("/deliveries/my-deliveries");
      const nextDeliveries = response.data?.deliveries || [];

      setDeliveries((currentDeliveries) => {
        const currentDeliveryMap = new Map(
          currentDeliveries.map((delivery) => [
            delivery?.id,
            `${delivery?.pickedUpAt || ""}|${delivery?.deliveredAt || ""}|${
              delivery?.order?.status || ""
            }`,
          ])
        );

        const updates = nextDeliveries.reduce((accumulator, delivery) => {
          const previousSnapshot = currentDeliveryMap.get(delivery?.id);
          const nextSnapshot = `${delivery?.pickedUpAt || ""}|${
            delivery?.deliveredAt || ""
          }|${delivery?.order?.status || ""}`;

          if (previousSnapshot && previousSnapshot !== nextSnapshot) {
            accumulator[delivery.id] = Date.now();
          }

          return accumulator;
        }, {});

        if (Object.keys(updates).length > 0) {
          setRecentlyUpdatedMap((currentMap) => ({
            ...currentMap,
            ...updates,
          }));
        }

        return nextDeliveries;
      });

      setLastUpdatedAt(new Date().toISOString());
    } catch (fetchError) {
      setError(getApiErrorMessage(fetchError, "Unable to load your assigned deliveries right now."));
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchDeliveries();
  }, []);

  useEffect(() => {
    const tickerId = setInterval(() => {
      setNow(Date.now());
      setRecentlyUpdatedMap((currentMap) =>
        Object.fromEntries(
          Object.entries(currentMap).filter(
            ([, timestamp]) => Date.now() - timestamp < 30000
          )
        )
      );
    }, 1000);

    const stopPolling = pollWhileVisible(() => fetchDeliveries(false));

    return () => {
      clearInterval(tickerId);
      stopPolling();
    };
  }, []);

  const handleMarkPickedUp = async (deliveryId) => {
    try {
      setUpdatingDeliveryId(deliveryId);
      setError("");
      await apiClient.patch(`/deliveries/${deliveryId}/picked-up`);
      await fetchDeliveries(false);
    } catch (updateError) {
      setError(getApiErrorMessage(updateError, "Unable to mark this delivery as picked up."));
    } finally {
      setUpdatingDeliveryId(null);
    }
  };

  const handleMarkDelivered = async (deliveryId) => {
    try {
      setUpdatingDeliveryId(deliveryId);
      setError("");
      await apiClient.patch(`/deliveries/${deliveryId}/delivered`, {});
      await fetchDeliveries(false);
    } catch (updateError) {
      setError(getApiErrorMessage(updateError, "Unable to mark this delivery as delivered."));
    } finally {
      setUpdatingDeliveryId(null);
    }
  };

  const filteredDeliveries = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return deliveries.filter((delivery) => {
      const order = delivery?.order;
      const deliveryState = getDeliveryState(delivery);
      const finished = ["Delivered", "Cancelled"].includes(deliveryState);
      if (finished !== history) return false;
      const matchesFilter =
        activeFilter === "All" || activeFilter === deliveryState;

      if (!matchesFilter) {
        return false;
      }

      if (!normalizedSearch) {
        return true;
      }

      return (
        String(order?.id || "").includes(normalizedSearch) ||
        order?.customer?.name?.toLowerCase().includes(normalizedSearch) ||
        order?.laundryShop?.name?.toLowerCase().includes(normalizedSearch)
      );
    });
  }, [activeFilter, deliveries, searchTerm, history]);

  const totalDeliveries = deliveries.length;
  const pendingPickup = deliveries.filter(
    (delivery) => getDeliveryState(delivery) === "Pending Pickup"
  ).length;
  const inDelivery = deliveries.filter(
    (delivery) => getDeliveryState(delivery) === "In Delivery"
  ).length;
  const delivered = deliveries.filter(
    (delivery) => getDeliveryState(delivery) === "Delivered"
  ).length;

  const summaryCards = [
    { label: "Total Deliveries", value: totalDeliveries, tone: "text-aqua" },
    { label: "Pending Pickup", value: pendingPickup, tone: "text-amber-200" },
    { label: "In Delivery", value: inDelivery, tone: "text-cyan-200" },
    { label: "Delivered", value: delivered, tone: "text-lime" },
  ];

  return (
    <div className="space-y-8">
      <PageHero
        eyebrow="Driver"
        title={history ? "Delivery history" : "Assigned pickups and deliveries"}
        actions={<Link className="btn-secondary" to={history ? "/driver/dashboard" : "/driver/history"}>{history ? "Active assignments" : "Delivery history"}</Link>}
        description={history ? "Completed deliveries and cancelled assignments." : "Collect and deliver your active assignments."}
      />

      {!history && <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <div key={card.label} className="panel p-6">
            <p className="text-sm text-slate-400">{card.label}</p>
            <h2 className={`mt-3 text-3xl font-semibold ${card.tone}`}>
              {card.value}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              Live delivery workload summary for your assigned route list.
            </p>
          </div>
        ))}
      </section>}

      <section className="panel p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-3">
            {(history ? ["All", "Delivered", "Cancelled"] : filterOptions.filter(option => option !== "Delivered")).map((filterOption) => (
              <button
                key={filterOption}
                type="button"
                onClick={() => setActiveFilter(filterOption)}
                className={[
                  "rounded-full border px-4 py-2 text-sm transition",
                  activeFilter === filterOption
                    ? "border-aqua/40 bg-aqua/10 text-aqua"
                    : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:text-white",
                ].join(" ")}
              >
                {filterOption}
              </button>
            ))}
          </div>

          <label className="block lg:w-80">
            <span className="sr-only">Search deliveries</span>
            <input
              type="search"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Search by order ID, customer, or laundry"
              className="w-full rounded-2xl border border-white/10 bg-slate-950/40 px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-aqua/40"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
          <span>{filteredDeliveries.length} matching deliveries</span>
          <span>
            Last updated{" "}
            {lastUpdatedAt ? formatRelativeTime(lastUpdatedAt, now) : "N/A"}
          </span>
        </div>
      </section>

      {loading ? (
        <section className="grid gap-6" aria-label="Loading deliveries">
          {[1, 2].map((card) => (
            <div key={card} className="panel p-6 md:p-8">
              <div className="skeleton h-6 w-32" />
              <div className="mt-4 skeleton h-8 w-1/2" />
              <div className="mt-4 space-y-2">
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-4/5" />
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {!loading && error ? (
        <section className="panel border border-red-400/30 bg-red-500/10 p-6 text-sm text-red-200">
          {error}
        </section>
      ) : null}

      {!loading && !error && filteredDeliveries.length === 0 ? (
        <section className="empty-state">
          <div className="text-3xl">🚚</div>
          <p className="mt-3 font-medium text-white">No deliveries right now</p>
          <p className="mt-2">
            {history ? "Finished assignments matching your filters appear here." : "New assignments appear here after dispatch."}
          </p>
        </section>
      ) : null}

      {!loading && !error && filteredDeliveries.length > 0 ? (
        <section className="space-y-6">
          {filteredDeliveries.map((delivery) => {
            const order = delivery?.order;
            const isPickedUp = Boolean(delivery?.pickedUpAt);
            const isDelivered = Boolean(delivery?.deliveredAt);

            return (
              <article key={delivery.id} className="panel p-6 md:p-8">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-aqua">
                      Delivery #{delivery.id}
                    </p>
                    <h2 className="mt-3 text-2xl font-semibold text-white">
                      Order #{order?.id ?? "N/A"}
                    </h2>
                    <p className="mt-3 text-sm leading-7 text-slate-300">
                      {order?.pickupAddress || "Pickup address unavailable"}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${
                        statusStyles[order?.status] ||
                        "border-white/15 bg-white/5 text-white"
                      }`}
                    >
                      {order?.status || "UNKNOWN"}
                    </span>

                    <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-200">
                      {getDeliveryState(delivery)}
                    </span>

                    {recentlyUpdatedMap[delivery.id] ? (
                      <span className="inline-flex items-center rounded-full border border-coral/30 bg-coral/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-coral">
                        Recently Updated
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl border border-white/10 bg-slate-950/30 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      Customer
                    </p>
                    <p className="mt-2 text-base text-white">
                      {order?.customer?.name || "Unavailable"}
                    </p>
                    <p className="mt-1 text-sm text-slate-400">
                      {order?.customer?.phone || "Phone unavailable"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-slate-950/30 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      Laundry Shop
                    </p>
                    <p className="mt-2 text-base text-white">
                      {order?.laundryShop?.name || "Unavailable"}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-slate-950/30 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      Picked Up At
                    </p>
                    <p className="mt-2 text-base text-white">
                      {formatTimestamp(delivery?.pickedUpAt, "Not yet")}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-slate-950/30 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      Delivered At
                    </p>
                    <p className="mt-2 text-base text-white">
                      {formatTimestamp(delivery?.deliveredAt, "Not yet")}
                    </p>
                  </div>
                </div>

                <div className="mt-6 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-slate-950/20 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      Pickup Note
                    </p>
                    <p className="mt-2 text-sm leading-7 text-slate-300">
                      {delivery?.pickupNote || "No pickup note provided."}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-slate-950/20 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                      Delivery Note
                    </p>
                    <p className="mt-2 text-sm leading-7 text-slate-300">
                      {delivery?.deliveryNote || "No delivery note recorded yet."}
                    </p>
                  </div>
                </div>

                {Array.isArray(order?.items) && order.items.length > 0 ? (
                  <div className="mt-6">
                    <h3 className="text-lg font-semibold text-white">
                      Assigned Services
                    </h3>
                    <div className="mt-4 grid gap-4">
                      {order.items.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-2xl border border-white/10 bg-slate-950/20 p-4"
                        >
                          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                            <div>
                              <h4 className="text-base font-semibold text-white">
                                {item?.service?.name || "Service unavailable"}
                              </h4>
                              <p className="mt-1 text-sm text-slate-400">
                                Qty: {item?.quantity ?? 0}
                              </p>
                            </div>

                            <span className="inline-flex w-fit items-center rounded-full border border-aqua/30 bg-aqua/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-aqua">
                              {item?.service?.unitType || "UNIT"}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="mt-6 border-t border-white/10 pt-6">
                  {!isPickedUp && order?.status === "ACCEPTED_BY_LAUNDRY" ? (
                    <button
                      type="button"
                      className="btn-primary w-full sm:w-auto"
                      disabled={updatingDeliveryId === delivery.id}
                      onClick={() => handleMarkPickedUp(delivery.id)}
                    >
                      {updatingDeliveryId === delivery.id
                        ? "Updating..."
                        : "Mark Picked Up"}
                    </button>
                  ) : null}

                  {!isDelivered && order?.status === "READY_FOR_DELIVERY" ? (
                    <button
                      type="button"
                      className="btn-primary w-full sm:w-auto"
                      disabled={updatingDeliveryId === delivery.id}
                      onClick={() => handleMarkDelivered(delivery.id)}
                    >
                      {updatingDeliveryId === delivery.id
                        ? "Updating..."
                        : "Mark Delivered"}
                    </button>
                  ) : null}

                  {isDelivered ? (
                    <span className="inline-flex items-center rounded-full border border-lime-400/30 bg-lime-500/10 px-4 py-2 text-sm font-semibold text-lime">
                      Delivered
                    </span>
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>
      ) : null}
    </div>
  );
}

export default DriverDashboard;
