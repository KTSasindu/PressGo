import { useEffect, useState } from "react";
import apiClient from "../api/apiClient.js";
import { getApiErrorMessage } from "../utils/apiError.js";
import { useNavigate } from "react-router-dom";
import { clearAuthData, getToken, saveAuthData } from "../utils/authStorage.js";

export default function ProfilePage() {
  const [profile, setProfile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "" });
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const [signOutBusy, setSignOutBusy] = useState(false);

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

  async function changePassword(event) {
    event.preventDefault();
    const token = getToken();
    setPasswordBusy(true);
    setPasswordMessage("");
    setPasswordError("");
    try {
      const { data } = await apiClient.patch("/auth/me/password", passwords);
      if (getToken() !== token) return;
      // The old token is now revoked, so keep this tab signed in with the new one.
      saveAuthData(data.token, data.user);
      setPasswords({ currentPassword: "", newPassword: "" });
      setPasswordMessage(data.message);
    } catch (err) {
      setPasswordError(getApiErrorMessage(err, "Unable to change password."));
    } finally {
      setPasswordBusy(false);
    }
  }

  async function signOutEverywhere() {
    setSignOutBusy(true);
    setPasswordError("");
    try {
      await apiClient.post("/auth/sign-out-everywhere");
      clearAuthData();
      navigate("/login");
    } catch (err) {
      setPasswordError(getApiErrorMessage(err, "Unable to sign out of other devices."));
      setSignOutBusy(false);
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
    {profile && <form onSubmit={changePassword} className="mt-10 space-y-4 border-t border-white/10 pt-6">
      <h2 className="text-xl font-semibold">Password and sessions</h2>
      {passwordError && <p role="alert" className="text-red-200">{passwordError}</p>}
      <label className="block">Current password<input className="field mt-2" type="password" autoComplete="current-password" required value={passwords.currentPassword} onChange={e => setPasswords({ ...passwords, currentPassword: e.target.value })} /></label>
      <label className="block">New password<input className="field mt-2" type="password" autoComplete="new-password" required minLength={8} aria-describedby="new-password-hint" value={passwords.newPassword} onChange={e => setPasswords({ ...passwords, newPassword: e.target.value })} /></label>
      <p id="new-password-hint" className="text-sm text-slate-300">At least 8 characters with an uppercase letter, a lowercase letter and a number. Other devices will be signed out.</p>
      <div className="flex flex-wrap gap-3">
        <button className="btn-primary" disabled={passwordBusy}>{passwordBusy ? "Changing…" : "Change password"}</button>
        <button type="button" className="btn-secondary" disabled={signOutBusy} onClick={signOutEverywhere}>{signOutBusy ? "Signing out…" : "Sign out of all devices"}</button>
      </div>
      {passwordMessage && <p role="status">{passwordMessage}</p>}
    </form>}
  </section>;
}
