import { useEffect, useState } from "react";
import apiClient from "../api/apiClient.js";
import { getApiErrorMessage } from "../utils/apiError.js";

export default function CreateShopForm({ onCreated }) {
  const [owners, setOwners] = useState(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get("/admin/users", { signal: controller.signal })
      .then(({ data }) => setOwners(data.users.filter(user => user.role === "LAUNDRY_OWNER")))
      .catch(err => { if (!controller.signal.aborted) setError(getApiErrorMessage(err, "Unable to load owners.")); });
    return () => controller.abort();
  }, []);

  async function create(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setSaving(true);
    setError("");
    try {
      const { data: result } = await apiClient.post("/laundries", { ...data, ownerId: Number(data.ownerId) });
      onCreated({ ...result.shop, owner: owners.find(owner => owner.id === Number(data.ownerId)), services: [] });
      form.reset();
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to create shop."));
    } finally {
      setSaving(false);
    }
  }

  return <details className="panel p-6">
    <summary className="cursor-pointer font-semibold">Create laundry shop</summary>
    <form onSubmit={create} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label>Owner<select className="field mt-1" name="ownerId" required defaultValue="">
        <option value="">{owners ? "Select an owner" : "Loading owners…"}</option>
        {owners?.map(owner => <option key={owner.id} value={owner.id}>{owner.name} · {owner.email}</option>)}
      </select></label>
      <label>Shop name<input name="name" className="field mt-1" minLength={2} required /></label>
      <label>Address<input name="address" className="field mt-1" minLength={3} required /></label>
      <label>Phone<input name="phone" type="tel" className="field mt-1" minLength={7} required /></label>
      {owners?.length === 0 && <p>Assign a laundry owner in Users first.</p>}
      {error && <p role="alert" className="text-red-200">{error}</p>}
      <button className="btn-primary" disabled={saving || !owners?.length}>{saving ? "Creating…" : "Create shop"}</button>
    </form>
  </details>;
}
