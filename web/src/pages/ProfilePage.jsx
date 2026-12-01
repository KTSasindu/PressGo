import { useEffect, useState } from "react";
import apiClient from "../api/apiClient.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { getToken, saveAuthData } from "../utils/authStorage.js";

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    apiClient.get("/auth/me", { signal: controller.signal })
      .then(({ data }) => setProfile(data.user))
      .catch(err => {
        if (!controller.signal.aborted) setError(getApiErrorMessage(err, "Unable to load profile."));
      });
    return () => controller.abort();
  }, []);

  async function save(event) {
    event.preventDefault();
    const token = getToken();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const { data } = await apiClient.patch("/auth/me", { name: profile.name.trim(), phone: profile.phone?.trim() || null });
      if (getToken() !== token) return;
      saveAuthData(token, data.user);
      setProfile(data.user);
      setMessage("Contact details saved.");
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to save contact details."));
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel mx-auto max-w-xl p-6">
    <h1 className="text-3xl font-semibold">My profile</h1>
    {error && <p role="alert" className="mt-4 text-red-200">{error}</p>}
    {!profile && !error && <p role="status" className="mt-4">Loading profile…</p>}
    {profile && <form onSubmit={save} className="mt-6 space-y-4">
      <p>Sign-in email · {profile.email}</p>
      <label className="block">Name<input className="field mt-2" autoComplete="name" required minLength={2} maxLength={100} value={profile.name} onChange={e => setProfile({ ...profile, name: e.target.value })} /></label>
      <label className="block">Phone (optional)<input className="field mt-2" type="tel" autoComplete="tel" maxLength={25} value={profile.phone || ""} onChange={e => setProfile({ ...profile, phone: e.target.value })} /></label>
      <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Save contact details"}</button>
      {message && <p role="status">{message}</p>}
    </form>}
  </section>;
}
