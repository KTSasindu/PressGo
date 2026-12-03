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

const statusActionMap = {
  PENDING: [
    { label: "Accept", status: "ACCEPTED_BY_LAUNDRY" },
    { label: "Reject order", status: "REJECTED" },
  ],
  ACCEPTED_BY_LAUNDRY: [{ label: "Cancel before pickup", status: "CANCELLED" }],
  PICKED_UP: [{ label: "Received at Shop · Start Washing", status: "WASHING" }],
  WASHING: [{ label: "Ready For Delivery", status: "READY_FOR_DELIVERY" }],
  DELIVERED: [{ label: "Complete Order", status: "COMPLETED" }],
};

const kanbanColumns = [
  { key: "PENDING", title: "Pending", statuses: ["PENDING"] },
  {
    key: "ACCEPTED_BY_LAUNDRY",
    title: "Accepted By Laundry",
    statuses: ["ACCEPTED_BY_LAUNDRY"],
  },
  { key: "PICKED_UP", title: "Awaiting Handover", statuses: ["PICKED_UP"] },
  { key: "WASHING", title: "Washing", statuses: ["WASHING"] },
  {
    key: "READY_FOR_DELIVERY",
    title: "Ready For Delivery",
    statuses: ["READY_FOR_DELIVERY"],
  },
  {
    key: "COMPLETED",
    title: "Delivered / Completed",
    statuses: ["DELIVERED", "COMPLETED"],
  },
];

const emptyShopForm = {
  name: "",
  address: "",
  phone: "",
  openTime: "",
  closeTime: "",
};

const emptyServiceForm = {
  name: "",
  description: "",
  price: "",
  unitType: "KG",
  estimatedTime: "",
};

const formatCurrency = (value) => `Rs. ${Number(value || 0)}`;

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleString("en-LK", {
        dateStyle: "medium",
        timeStyle: "short",
      })
    : "N/A";

const getAvailableActions = (status) => statusActionMap[status] || [];
const formatStatusLabel = (value) => value?.replaceAll("_", " ") || "UNKNOWN";

const getOrderActivityDate = (order) => {
  const rawValue = order?.pickupDate || order?.createdAt;
  return rawValue ? new Date(rawValue) : null;
};

const isSameDay = (date, reference) =>
  date.getFullYear() === reference.getFullYear() &&
  date.getMonth() === reference.getMonth() &&
  date.getDate() === reference.getDate();

function OwnerDashboard() {
  const [shops, setShops] = useState(null);
  const [shopId, setShopId] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get("/laundries/owner/shops", { signal: controller.signal })
      .then(({ data }) => {
        setShops(data.shops);
        setShopId(data.shops[0]?.id);
      })
      .catch(err => { if (!controller.signal.aborted) setError(getApiErrorMessage(err, "Unable to load shops.")); });
    return () => controller.abort();
  }, []);
  if (error) return <p role="alert" className="panel p-6">{error}</p>;
  if (!shops) return <p role="status" className="panel p-6">Loading shops…</p>;
  if (!shops.length) return <section className="panel p-6"><h1 className="text-2xl">Your shop workspace</h1><p className="mt-3">An administrator can assign a shop to this account.</p></section>;
  return <div className="space-y-4">
    {shops.length > 1 && <label className="block">Shop workspace
      <select className="field mt-1" value={shopId} onChange={e => setShopId(Number(e.target.value))}>
        {shops.map(shop => <option key={shop.id} value={shop.id}>{shop.name}</option>)}
      </select>
    </label>}
    <OwnerWorkspace key={shopId} shopId={shopId} onRename={name => setShops(current => current.map(shop => shop.id === shopId ? { ...shop, name } : shop))} />
  </div>;
}

function OwnerWorkspace({ shopId, onRename }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [orderSearch, setOrderSearch] = useState("");
  const [orderFilter, setOrderFilter] = useState("All");
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [recentlyUpdatedMap, setRecentlyUpdatedMap] = useState({});

  const [shop, setShop] = useState(null);
  const [shopForm, setShopForm] = useState(emptyShopForm);
  const [shopLoading, setShopLoading] = useState(true);
  const [shopError, setShopError] = useState("");
  const [shopSuccess, setShopSuccess] = useState("");
  const [savingShop, setSavingShop] = useState(false);

  const [services, setServices] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [servicesError, setServicesError] = useState("");
  const [serviceSuccess, setServiceSuccess] = useState("");
  const [serviceForm, setServiceForm] = useState(emptyServiceForm);
  const [serviceSubmitting, setServiceSubmitting] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [editingServiceForm, setEditingServiceForm] = useState(emptyServiceForm);
  const [updatingServiceId, setUpdatingServiceId] = useState(null);
  const [deletingServiceId, setDeletingServiceId] = useState(null);

  const fetchOrders = async (showLoader = true) => {
    try {
      if (showLoader) {
        setLoading(true);
      }
      setError("");
      const response = await apiClient.get("/orders/owner/orders", { params: { shopId } });
      const nextOrders = response.data?.orders || [];

      setOrders((currentOrders) => {
        const currentOrderMap = new Map(
          currentOrders.map((order) => [order?.id, order?.status])
        );
        const updates = nextOrders.reduce((accumulator, order) => {
          const previousStatus = currentOrderMap.get(order?.id);

          if (previousStatus && previousStatus !== order?.status) {
            accumulator[order.id] = Date.now();
          }

          return accumulator;
        }, {});

        if (Object.keys(updates).length > 0) {
          setRecentlyUpdatedMap((currentMap) => ({
            ...currentMap,
            ...updates,
          }));
        }

        return nextOrders;
      });
      setLastUpdatedAt(new Date().toISOString());
    } catch (fetchError) {
      setError(getApiErrorMessage(fetchError, "Unable to load laundry owner orders right now."));
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  };

  const fetchShop = async () => {
    try {
      setShopLoading(true);
      setShopError("");
      const response = await apiClient.get("/laundries/owner/my-shop", { params: { shopId } });
      const nextShop = response.data?.shop || null;
      setShop(nextShop);
      setServices(nextShop?.services || []);
      setShopForm({
        name: nextShop?.name || "",
        address: nextShop?.address || "",
        phone: nextShop?.phone || "",
        openTime: nextShop?.openTime || "",
        closeTime: nextShop?.closeTime || "",
      });
    } catch (fetchError) {
      setShopError(getApiErrorMessage(fetchError, "Unable to load your shop profile right now."));
    } finally {
      setShopLoading(false);
      setServicesLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
    fetchShop();
  }, []);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setNow(Date.now());
      setRecentlyUpdatedMap((currentMap) =>
        Object.fromEntries(
          Object.entries(currentMap).filter(
            ([, timestamp]) => Date.now() - timestamp < 30000
          )
        )
      );
    }, 1000);

    return () => {
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const stopPolling = pollWhileVisible(() => fetchOrders(false));

    return () => {
      stopPolling();
    };
  }, []);

  const handleStatusUpdate = async (orderId, status) => {
    if (["CANCELLED", "REJECTED"].includes(status) && !window.confirm(`Close order #${orderId} as ${status.toLowerCase()}?`)) return;
    try {
      setUpdatingOrderId(orderId);
      setError("");
      await apiClient.patch(`/orders/${orderId}/status`, { status });
      await fetchOrders();
    } catch (updateError) {
      setError(getApiErrorMessage(updateError, "Unable to update order status right now."));
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleShopChange = (event) => {
    const { name, value } = event.target;
    setShopForm((current) => ({ ...current, [name]: value }));
  };

  const handleShopSubmit = async (event) => {
    event.preventDefault();

    if (!shop?.id) {
      setShopError("No laundry shop is available to update.");
      return;
    }

    try {
      setSavingShop(true);
      setShopError("");
      setShopSuccess("");
      const response = await apiClient.patch(`/laundries/${shop.id}`, {
        name: shopForm.name,
        address: shopForm.address,
        phone: shopForm.phone,
        openTime: shopForm.openTime,
        closeTime: shopForm.closeTime,
      });
      const updatedShop = response.data?.shop || shop;
      setShop(updatedShop);
      onRename(updatedShop.name);
      setShopForm({
        name: updatedShop?.name || "",
        address: updatedShop?.address || "",
        phone: updatedShop?.phone || "",
        openTime: updatedShop?.openTime || "",
        closeTime: updatedShop?.closeTime || "",
      });
      setShopSuccess("Shop profile updated successfully.");
    } catch (updateError) {
      setShopError(getApiErrorMessage(updateError, "Unable to update your shop profile right now."));
    } finally {
      setSavingShop(false);
    }
  };

  const handleServiceFormChange = (event) => {
    const { name, value } = event.target;
    setServiceForm((current) => ({ ...current, [name]: value }));
  };

  const handleCreateService = async (event) => {
    event.preventDefault();

    if (!shop?.id) {
      setServicesError("Your laundry shop must exist before adding services.");
      return;
    }

    try {
      setServiceSubmitting(true);
      setServicesError("");
      setServiceSuccess("");
      const response = await apiClient.post("/services", {
        laundryShopId: Number(shop.id),
        name: serviceForm.name,
        description: serviceForm.description || undefined,
        price: Number(serviceForm.price),
        unitType: serviceForm.unitType,
        estimatedTime: serviceForm.estimatedTime || undefined,
      });
      setServices((current) => [response.data?.service, ...current].filter(Boolean));
      setServiceForm(emptyServiceForm);
      setServiceSuccess("Service created successfully.");
    } catch (createError) {
      setServicesError(getApiErrorMessage(createError, "Unable to create the service right now."));
    } finally {
      setServiceSubmitting(false);
    }
  };

  const startEditingService = (service) => {
    setEditingServiceId(service.id);
    setEditingServiceForm({
      name: service?.name || "",
      description: service?.description || "",
      price: String(service?.price ?? ""),
      unitType: service?.unitType || "KG",
      estimatedTime: service?.estimatedTime || "",
    });
    setServiceSuccess("");
    setServicesError("");
  };

  const handleEditingServiceChange = (event) => {
    const { name, value } = event.target;
    setEditingServiceForm((current) => ({ ...current, [name]: value }));
  };

  const handleUpdateService = async (serviceId) => {
    try {
      setUpdatingServiceId(serviceId);
      setServicesError("");
      setServiceSuccess("");
      const response = await apiClient.patch(`/services/${serviceId}`, {
        name: editingServiceForm.name,
        description: editingServiceForm.description || undefined,
        price: Number(editingServiceForm.price),
        unitType: editingServiceForm.unitType,
        estimatedTime: editingServiceForm.estimatedTime || undefined,
      });
      const updatedService = response.data?.service;
      setServices((current) =>
        current.map((service) =>
          service.id === serviceId ? updatedService || service : service
        )
      );
      setEditingServiceId(null);
      setEditingServiceForm(emptyServiceForm);
      setServiceSuccess("Service updated successfully.");
    } catch (updateError) {
      setServicesError(getApiErrorMessage(updateError, "Unable to update the service right now."));
    } finally {
      setUpdatingServiceId(null);
    }
  };

  // Retired services stay on old orders and receipts but customers can no longer book them.
  const handleToggleServiceActive = async (service) => {
    const nextActive = service.isActive === false;
    try {
      setUpdatingServiceId(service.id);
      setServicesError("");
      setServiceSuccess("");
      const response = await apiClient.patch(`/services/${service.id}`, { isActive: nextActive });
      const updatedService = response.data?.service;
      setServices((current) =>
        current.map((row) => (row.id === service.id ? updatedService || { ...row, isActive: nextActive } : row))
      );
      setServiceSuccess(nextActive ? "Service restored. Customers can book it again." : "Service retired. Customers can no longer book it.");
    } catch (toggleError) {
      setServicesError(getApiErrorMessage(toggleError, "Unable to update the service right now."));
    } finally {
      setUpdatingServiceId(null);
    }
  };

  const handleDeleteService = async (serviceId) => {
    try {
      setDeletingServiceId(serviceId);
      setServicesError("");
      setServiceSuccess("");
      await apiClient.delete(`/services/${serviceId}`);
      setServices((current) =>
        current.filter((service) => service.id !== serviceId)
      );
      if (editingServiceId === serviceId) {
        setEditingServiceId(null);
        setEditingServiceForm(emptyServiceForm);
      }
      setServiceSuccess("Service deleted successfully.");
    } catch (deleteError) {
      setServicesError(getApiErrorMessage(deleteError, "Unable to delete the service right now."));
    } finally {
      setDeletingServiceId(null);
    }
  };

  const pendingOrders = orders.filter((order) => order?.status === "PENDING").length;
  const completedOrders = orders.filter(
    (order) => order?.status === "COMPLETED"
  ).length;
  const totalPaidRevenue = orders
    .filter((order) => order?.paymentStatus === "PAID")
    .reduce((sum, order) => sum + Number(order?.totalAmount || 0), 0);
  const pendingRevenue = orders
    .filter((order) => order?.paymentStatus === "PENDING" && !["REJECTED", "CANCELLED"].includes(order.status))
    .reduce((sum, order) => sum + Number(order?.totalAmount || 0), 0);
  const completedPaidOrders = orders.filter(
    (order) =>
      order?.status === "COMPLETED" && order?.paymentStatus === "PAID"
  ).length;

  const filteredOrders = useMemo(() => {
    const normalizedSearch = orderSearch.trim().toLowerCase();
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setHours(0, 0, 0, 0);
    weekStart.setDate(now.getDate() - now.getDay());
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 7);

    return orders.filter((order) => {
      const matchesSearch =
        !normalizedSearch ||
        String(order?.id || "").includes(normalizedSearch) ||
        order?.customer?.name?.toLowerCase().includes(normalizedSearch);

      if (!matchesSearch) {
        return false;
      }

      if (orderFilter === "All") {
        return true;
      }

      const activityDate = getOrderActivityDate(order);

      if (!activityDate || Number.isNaN(activityDate.getTime())) {
        return false;
      }

      if (orderFilter === "Today") {
        return isSameDay(activityDate, now);
      }

      if (orderFilter === "This Week") {
        return activityDate >= weekStart && activityDate < weekEnd;
      }

      return true;
    });
  }, [orderFilter, orderSearch, orders]);

  const kanbanOrders = useMemo(
    () =>
      kanbanColumns.map((column) => ({
        ...column,
        orders: filteredOrders.filter((order) =>
          column.statuses.includes(order?.status)
        ),
      })),
    [filteredOrders]
  );

  const archivedOrders = useMemo(
    () =>
      filteredOrders.filter((order) =>
        ["CANCELLED", "REJECTED"].includes(order?.status)
      ),
    [filteredOrders]
  );

  const summaryCards = [
    { label: "Pending Orders", value: pendingOrders, tone: "text-amber-200" },
    {
      label: "Orders In Washing",
      value: orders.filter((order) => order?.status === "WASHING").length,
      tone: "text-indigo-200",
    },
    {
      label: "Ready For Delivery",
      value: orders.filter((order) => order?.status === "READY_FOR_DELIVERY").length,
      tone: "text-violet-200",
    },
    { label: "Completed Orders", value: completedOrders, tone: "text-lime" },
  ];

  const revenueCards = [
    {
      label: "Total Paid Revenue",
      value: formatCurrency(totalPaidRevenue),
      tone: "text-lime",
    },
    {
      label: "Pending Revenue",
      value: formatCurrency(pendingRevenue),
      tone: "text-amber-200",
    },
    {
      label: "Completed Paid Orders",
      value: completedPaidOrders,
      tone: "text-aqua",
    },
  ];

  return (
    <div className="space-y-8">
      <PageHero
        eyebrow="Laundry Owner"
        title="Run shop operations from one focused workspace."
        description="Review incoming customer orders, manage your shop profile, shape your service catalog, and keep the laundry workflow moving smoothly."
      />

      <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <div key={card.label} className="panel p-6">
            <p className="text-sm text-slate-400">{card.label}</p>
            <h2 className={`mt-3 text-3xl font-semibold ${card.tone}`}>
              {card.value}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              Live operations summary based on your current shop orders.
            </p>
          </div>
        ))}
      </section>

      <section className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {revenueCards.map((card) => (
          <div key={card.label} className="panel p-6">
            <p className="text-sm text-slate-400">{card.label}</p>
            <h2 className={`mt-3 text-3xl font-semibold ${card.tone}`}>
              {card.value}
            </h2>
            <p className="mt-3 text-sm leading-7 text-slate-300">
              Payment visibility for your current laundry shop workload.
            </p>
          </div>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_1.4fr]">
        <div className="panel p-6 md:p-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.28em] text-aqua">
                Shop Profile
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-white">
                Manage your laundry shop
              </h2>
            </div>

            {shop?.status ? (
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${
                  shop.status === "ACTIVE"
                    ? "border-lime-400/30 bg-lime-500/10 text-lime-200"
                    : "border-slate-400/30 bg-slate-500/10 text-slate-200"
                }`}
              >
                {shop.status}
              </span>
            ) : null}
          </div>

          {shopLoading ? (
            <div className="mt-6 rounded-2xl border border-white/10 bg-slate-950/20 p-4 text-sm text-slate-300">
              Loading shop profile...
            </div>
          ) : null}

          {!shopLoading && shopError ? (
            <div role="alert" className="mt-6 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
              {shopError}
            </div>
          ) : null}

          {!shopLoading && shopSuccess ? (
            <div role="status" className="mt-6 rounded-2xl border border-lime-400/30 bg-lime-500/10 p-4 text-sm text-lime-100">
              {shopSuccess}
            </div>
          ) : null}

          {!shopLoading && !shopError && shop ? (
            <form className="mt-6 space-y-4" onSubmit={handleShopSubmit}>
              <div>
                <label htmlFor="shop-name" className="mb-2 block text-sm text-slate-300">
                  Shop Name
                </label>
                <input
                  id="shop-name"
                  name="name"
                  className="field"
                  value={shopForm.name}
                  onChange={handleShopChange}
                  disabled={savingShop}
                  required
                />
              </div>

              <div>
                <label htmlFor="shop-address" className="mb-2 block text-sm text-slate-300">
                  Address
                </label>
                <textarea
                  id="shop-address"
                  name="address"
                  rows="3"
                  className="field resize-none"
                  value={shopForm.address}
                  onChange={handleShopChange}
                  disabled={savingShop}
                  required
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="shop-phone" className="mb-2 block text-sm text-slate-300">
                    Phone
                  </label>
                  <input
                    id="shop-phone"
                    name="phone"
                    className="field"
                    value={shopForm.phone}
                    onChange={handleShopChange}
                    disabled={savingShop}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="shop-status" className="mb-2 block text-sm text-slate-300">
                    Status
                  </label>
                  <input
                    id="shop-status"
                    className="field"
                    value={shop.status || "N/A"}
                    disabled
                    readOnly
                  />
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="shop-openTime" className="mb-2 block text-sm text-slate-300">
                    Open Time
                  </label>
                  <input
                    id="shop-openTime"
                    type="time"
                    name="openTime"
                    className="field"
                    value={shopForm.openTime}
                    onChange={handleShopChange}
                    disabled={savingShop}
                  />
                </div>
                <div>
                  <label htmlFor="shop-closeTime" className="mb-2 block text-sm text-slate-300">
                    Close Time
                  </label>
                  <input
                    id="shop-closeTime"
                    type="time"
                    name="closeTime"
                    className="field"
                    value={shopForm.closeTime}
                    onChange={handleShopChange}
                    disabled={savingShop}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 p-4 text-sm text-amber-100">
                Shop profile updates currently depend on backend owner
                permission for `PATCH /api/laundries/:id`. If the backend still
                restricts this route to admins, saving will return the backend
                permission message.
              </div>

              <button type="submit" className="btn-primary" disabled={savingShop}>
                {savingShop ? "Saving..." : "Save Shop Profile"}
              </button>
            </form>
          ) : null}
        </div>

        <div className="panel p-6 md:p-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-aqua">
              Services Management
            </p>
            <h2 className="mt-2 text-2xl font-semibold text-white">
              Manage your service catalog
            </h2>
          </div>

          {servicesError ? (
            <div role="alert" className="mt-6 rounded-2xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-200">
              {servicesError}
            </div>
          ) : null}

          {serviceSuccess ? (
            <div role="status" className="mt-6 rounded-2xl border border-lime-400/30 bg-lime-500/10 p-4 text-sm text-lime-100">
              {serviceSuccess}
            </div>
          ) : null}

          <form className="mt-6 grid gap-4 md:grid-cols-2" onSubmit={handleCreateService}>
            <div>
              <label htmlFor="new-service-name" className="mb-2 block text-sm text-slate-300">
                Service Name
              </label>
              <input
                id="new-service-name"
                name="name"
                className="field"
                value={serviceForm.name}
                onChange={handleServiceFormChange}
                disabled={serviceSubmitting}
                required
              />
            </div>

            <div>
              <label htmlFor="new-service-unitType" className="mb-2 block text-sm text-slate-300">
                Unit Type
              </label>
              <select
                id="new-service-unitType"
                name="unitType"
                className="field"
                value={serviceForm.unitType}
                onChange={handleServiceFormChange}
                disabled={serviceSubmitting}
              >
                <option value="KG">KG</option>
                <option value="ITEM">ITEM</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label htmlFor="new-service-description" className="mb-2 block text-sm text-slate-300">
                Description
              </label>
              <textarea
                id="new-service-description"
                name="description"
                rows="3"
                className="field resize-none"
                value={serviceForm.description}
                onChange={handleServiceFormChange}
                disabled={serviceSubmitting}
              />
            </div>

            <div>
              <label htmlFor="new-service-price" className="mb-2 block text-sm text-slate-300">
                Price
              </label>
              <input
                id="new-service-price"
                name="price"
                type="number"
                min="0"
                step="0.01"
                className="field"
                value={serviceForm.price}
                onChange={handleServiceFormChange}
                disabled={serviceSubmitting}
                required
              />
            </div>

            <div>
              <label htmlFor="new-service-estimatedTime" className="mb-2 block text-sm text-slate-300">
                Estimated Time
              </label>
              <input
                id="new-service-estimatedTime"
                name="estimatedTime"
                className="field"
                value={serviceForm.estimatedTime}
                onChange={handleServiceFormChange}
                disabled={serviceSubmitting}
                placeholder="24 hours"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="btn-primary"
                disabled={serviceSubmitting || !shop?.id}
              >
                {serviceSubmitting ? "Creating..." : "Add New Service"}
              </button>
            </div>
          </form>

          {servicesLoading ? (
            <div className="mt-8 rounded-2xl border border-white/10 bg-slate-950/20 p-4 text-sm text-slate-300">
              Loading services...
            </div>
          ) : null}

          {!servicesLoading && services.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-dashed border-white/15 bg-slate-950/20 p-4 text-sm text-slate-300">
              No services added yet. Create your first service above.
            </div>
          ) : null}

          {!servicesLoading && services.length > 0 ? (
            <div className="mt-8 grid gap-4">
              {services.map((service) => {
                const isEditing = editingServiceId === service.id;

                return (
                  <div
                    key={service.id}
                    className="rounded-3xl border border-white/10 bg-slate-950/20 p-5"
                  >
                    {isEditing ? (
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <label htmlFor={`service-${service.id}-name`} className="mb-2 block text-sm text-slate-300">
                            Service Name
                          </label>
                          <input
                            id={`service-${service.id}-name`}
                            name="name"
                            className="field"
                            value={editingServiceForm.name}
                            onChange={handleEditingServiceChange}
                            disabled={updatingServiceId === service.id}
                          />
                        </div>

                        <div>
                          <label htmlFor={`service-${service.id}-unitType`} className="mb-2 block text-sm text-slate-300">
                            Unit Type
                          </label>
                          <select
                            id={`service-${service.id}-unitType`}
                            name="unitType"
                            className="field"
                            value={editingServiceForm.unitType}
                            onChange={handleEditingServiceChange}
                            disabled={updatingServiceId === service.id}
                          >
                            <option value="KG">KG</option>
                            <option value="ITEM">ITEM</option>
                          </select>
                        </div>

                        <div className="md:col-span-2">
                          <label htmlFor={`service-${service.id}-description`} className="mb-2 block text-sm text-slate-300">
                            Description
                          </label>
                          <textarea
                            id={`service-${service.id}-description`}
                            name="description"
                            rows="3"
                            className="field resize-none"
                            value={editingServiceForm.description}
                            onChange={handleEditingServiceChange}
                            disabled={updatingServiceId === service.id}
                          />
                        </div>

                        <div>
                          <label htmlFor={`service-${service.id}-price`} className="mb-2 block text-sm text-slate-300">
                            Price
                          </label>
                          <input
                            id={`service-${service.id}-price`}
                            name="price"
                            type="number"
                            min="0"
                            step="0.01"
                            className="field"
                            value={editingServiceForm.price}
                            onChange={handleEditingServiceChange}
                            disabled={updatingServiceId === service.id}
                          />
                        </div>

                        <div>
                          <label htmlFor={`service-${service.id}-estimatedTime`} className="mb-2 block text-sm text-slate-300">
                            Estimated Time
                          </label>
                          <input
                            id={`service-${service.id}-estimatedTime`}
                            name="estimatedTime"
                            className="field"
                            value={editingServiceForm.estimatedTime}
                            onChange={handleEditingServiceChange}
                            disabled={updatingServiceId === service.id}
                          />
                        </div>

                        <div className="md:col-span-2 flex flex-wrap gap-3">
                          <button
                            type="button"
                            className="btn-primary"
                            disabled={updatingServiceId === service.id}
                            onClick={() => handleUpdateService(service.id)}
                          >
                            {updatingServiceId === service.id
                              ? "Saving..."
                              : "Save Changes"}
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={updatingServiceId === service.id}
                            onClick={() => {
                              setEditingServiceId(null);
                              setEditingServiceForm(emptyServiceForm);
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                          <div>
                            <h3 className="text-xl font-semibold text-white">
                              {service?.name || "Service"}
                              {service?.isActive === false && (
                                <span className="ml-3 rounded-full border border-amber-300/30 bg-amber-300/10 px-3 py-1 align-middle text-xs font-semibold text-amber-200">
                                  Retired
                                </span>
                              )}
                            </h3>
                            <p className="mt-2 text-sm leading-7 text-slate-300">
                              {service?.description || "No description provided."}
                            </p>
                          </div>

                          <div className="flex flex-wrap gap-3">
                            <span className="inline-flex items-center rounded-full border border-aqua/30 bg-aqua/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-aqua">
                              {service?.unitType || "UNIT"}
                            </span>
                            <span className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-200">
                              {formatCurrency(service?.price)}
                            </span>
                          </div>
                        </div>

                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          <div className="rounded-2xl border border-white/10 bg-slate-950/20 p-4">
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Estimated Time
                            </p>
                            <p className="mt-2 text-base text-white">
                              {service?.estimatedTime || "Not specified"}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-white/10 bg-slate-950/20 p-4">
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Created
                            </p>
                            <p className="mt-2 text-base text-white">
                              {formatDate(service?.createdAt)}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap gap-3">
                          <button
                            type="button"
                            className="btn-secondary"
                            onClick={() => startEditingService(service)}
                          >
                            Edit Service
                          </button>
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={updatingServiceId === service.id}
                            onClick={() => handleToggleServiceActive(service)}
                          >
                            {updatingServiceId === service.id
                              ? "Saving..."
                              : service?.isActive === false
                                ? "Restore Service"
                                : "Retire Service"}
                          </button>
                          <button
                            type="button"
                            className="btn-secondary border-red-400/20 text-red-200 hover:border-red-400/40 hover:text-red-100"
                            disabled={deletingServiceId === service.id}
                            onClick={() => handleDeleteService(service.id)}
                          >
                            {deletingServiceId === service.id
                              ? "Deleting..."
                              : "Delete Service"}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </section>

      {loading ? (
        <section className="grid gap-6 xl:grid-cols-3" aria-label="Loading owner orders">
          {[1, 2, 3].map((card) => (
            <div key={card} className="panel p-6">
              <div className="skeleton h-6 w-1/3" />
              <div className="mt-4 skeleton h-8 w-2/3" />
              <div className="mt-4 space-y-2">
                <div className="skeleton h-4 w-full" />
                <div className="skeleton h-4 w-5/6" />
              </div>
            </div>
          ))}
        </section>
      ) : null}

      {!loading && error ? (
        <section role="alert" className="panel border border-red-400/30 bg-red-500/10 p-6 text-sm text-red-200">
          {error}
        </section>
      ) : null}

      {!loading && !error && orders.length === 0 ? (
        <section className="empty-state">
          <div className="text-3xl">🧼</div>
          <p className="mt-3 font-medium text-white">No customer orders yet</p>
          <p className="mt-2">
            New orders for your laundry shop will appear here once customers
            start booking services.
          </p>
        </section>
      ) : null}

      {!loading && !error && orders.length > 0 ? (
        <section className="space-y-6">
          <div className="panel p-6 md:p-8">
            <div className="flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.28em] text-aqua">
                  Order Workspace
                </p>
                <h2 className="mt-2 text-2xl font-semibold text-white">
                  Manage the full laundry workflow visually
                </h2>
                <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300">
                  Search live orders, focus on this week&apos;s workload, and
                  move customer orders through each service stage.
                </p>
              </div>

              <div className="text-sm text-slate-400">
                <div>Showing {filteredOrders.length} matched orders</div>
                <div className="mt-1 text-xs uppercase tracking-[0.2em] text-aqua">
                  Live order board
                </div>
                <div className="mt-1 text-xs">
                  Last updated{" "}
                  {lastUpdatedAt ? formatRelativeTime(lastUpdatedAt, now) : "N/A"}
                </div>
              </div>
            </div>

            <div className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_14rem]">
              <label className="block">
                <span className="sr-only">Search owner orders</span>
                <input
                  type="search"
                  className="field"
                  value={orderSearch}
                  onChange={(event) => setOrderSearch(event.target.value)}
                  placeholder="Search by order ID or customer name"
                />
              </label>

              <label className="block">
                <span className="sr-only">Filter owner orders by date</span>
                <select
                  className="field"
                  value={orderFilter}
                  onChange={(event) => setOrderFilter(event.target.value)}
                >
                  <option value="All">All</option>
                  <option value="Today">Today</option>
                  <option value="This Week">This Week</option>
                </select>
              </label>
            </div>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="panel p-6 text-sm text-slate-300">
              No owner orders matched your current search or date filter.
            </div>
          ) : (
            <>
              <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
                {kanbanOrders.map((column) => (
                  <section key={column.key} className="panel p-4 md:p-5">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-aqua">
                          {column.title}
                        </p>
                        <h3 className="mt-2 text-lg font-semibold text-white">
                          {column.orders.length} order
                          {column.orders.length === 1 ? "" : "s"}
                        </h3>
                      </div>

                      <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-slate-300">
                        {column.key === "COMPLETED" ? "Final" : "Live"}
                      </span>
                    </div>

                    <div className="mt-5 space-y-4">
                      {column.orders.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-white/15 bg-slate-950/20 p-4 text-sm text-slate-300">
                          No orders in this column right now.
                        </div>
                      ) : (
                        column.orders.map((order) => (
                          <article
                            key={order.id}
                            className="rounded-3xl border border-white/10 bg-slate-950/25 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div>
                                <p className="text-xs font-semibold uppercase tracking-[0.24em] text-aqua">
                                  Order #{order.id}
                                </p>
                                <h4 className="mt-2 text-lg font-semibold text-white">
                                  {order?.customer?.name || "Customer unavailable"}
                                </h4>
                                <p className="mt-1 text-sm text-slate-400">
                                  {order?.customer?.phone || "Phone unavailable"}
                                </p>
                              </div>

                              <span
                                className={`inline-flex items-center rounded-full border px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] ${
                                  statusStyles[order?.status] ||
                                  "border-white/15 bg-white/5 text-white"
                                }`}
                              >
                                {formatStatusLabel(order?.status)}
                              </span>

                              {recentlyUpdatedMap[order.id] ? (
                                <span className="inline-flex items-center rounded-full border border-coral/30 bg-coral/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-coral">
                                  Recently Updated
                                </span>
                              ) : null}
                            </div>

                            <div className="mt-4 space-y-3 text-sm text-slate-300">
                              <p>{order?.pickupAddress || "Pickup address unavailable"}</p>
                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                    Pickup Date
                                  </p>
                                  <p className="mt-2 text-white">
                                    {formatTimestamp(order?.pickupDate)}
                                  </p>
                                </div>
                                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                    Total Amount
                                  </p>
                                  <p className="mt-2 text-white">
                                    {formatCurrency(order?.totalAmount)}
                                  </p>
                                </div>
                              </div>

                              <div className="grid gap-3 sm:grid-cols-2">
                                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                    Services
                                  </p>
                                  <p className="mt-2 text-white">
                                    {order?.items?.length || 0}
                                  </p>
                                </div>
                                <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                                  <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                                    Payment
                                  </p>
                                  <p className="mt-2 text-white">
                                    {order?.paymentStatus || "UNKNOWN"}
                                  </p>
                                </div>
                              </div>
                            </div>

                            <div className="mt-5 flex flex-wrap gap-3">
                              <Link
                                to={`/orders/${order.id}`}
                                className="btn-secondary"
                              >
                                View Details
                              </Link>

                              {getAvailableActions(order?.status).map((action) => (
                                <button
                                  key={`${order.id}-${action.status}`}
                                  type="button"
                                  className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
                                  disabled={updatingOrderId === order.id}
                                  onClick={() =>
                                    handleStatusUpdate(order.id, action.status)
                                  }
                                >
                                  {updatingOrderId === order.id
                                    ? "Updating..."
                                    : action.label}
                                </button>
                              ))}
                            </div>
                          </article>
                        ))
                      )}
                    </div>
                  </section>
                ))}
              </div>

              <section className="panel p-6 md:p-8">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.28em] text-coral">
                      Exceptions
                    </p>
                    <h2 className="mt-2 text-2xl font-semibold text-white">
                      Cancelled & Rejected Orders
                    </h2>
                  </div>

                  <span className="text-sm text-slate-400">
                    {archivedOrders.length} archived order
                    {archivedOrders.length === 1 ? "" : "s"}
                  </span>
                </div>

                {archivedOrders.length === 0 ? (
                  <div className="mt-6 rounded-2xl border border-dashed border-white/15 bg-slate-950/20 p-4 text-sm text-slate-300">
                    No cancelled or rejected orders matched the current filters.
                  </div>
                ) : (
                  <div className="mt-6 grid gap-4 lg:grid-cols-2">
                    {archivedOrders.map((order) => (
                      <article
                        key={order.id}
                        className="rounded-3xl border border-red-400/20 bg-red-500/5 p-5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-coral">
                              Order #{order.id}
                            </p>
                            <h3 className="mt-2 text-lg font-semibold text-white">
                              {order?.customer?.name || "Customer unavailable"}
                            </h3>
                            <p className="mt-1 text-sm text-slate-400">
                              {order?.customer?.phone || "Phone unavailable"}
                            </p>
                          </div>

                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.2em] ${
                              statusStyles[order?.status] ||
                              "border-white/15 bg-white/5 text-white"
                            }`}
                          >
                            {formatStatusLabel(order?.status)}
                          </span>
                        </div>

                        <p className="mt-4 text-sm leading-7 text-slate-300">
                          {order?.pickupAddress || "Pickup address unavailable"}
                        </p>

                        <div className="mt-4 grid gap-3 sm:grid-cols-3">
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Pickup Date
                            </p>
                            <p className="mt-2 text-white">
                              {formatDate(order?.pickupDate)}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Amount
                            </p>
                            <p className="mt-2 text-white">
                              {formatCurrency(order?.totalAmount)}
                            </p>
                          </div>
                          <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                            <p className="text-xs uppercase tracking-[0.2em] text-slate-400">
                              Services
                            </p>
                            <p className="mt-2 text-white">
                              {order?.items?.length || 0}
                            </p>
                          </div>
                        </div>

                        <div className="mt-5">
                          <Link
                            to={`/orders/${order.id}`}
                            className="btn-secondary"
                          >
                            View Details
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}

export default OwnerDashboard;
