import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  clearAuthData,
  dashboardPaths,
  getUser,
  isAuthenticated,
  subscribeSession,
  getStoredUser,
} from "../utils/authStorage.js";
import NotificationBell from "./NotificationBell.jsx";

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const lastPath = useRef(location.pathname);
  const authenticated = isAuthenticated();
  useSyncExternalStore(subscribeSession, getStoredUser);
  const user = getUser();
  const displayName = user?.name || "Account";
  const displayEmail = user?.email || "Signed-in session";
  const displayRole = user?.role || "USER";
  const dashboardPath = dashboardPaths[user?.role];
  const ordersPath = user?.role === "CUSTOMER" ? "/customer/orders" : null;
  const navItems = authenticated
    ? [
        { label: "Dashboard", to: dashboardPath },
        { label: "My profile", to: "/profile" },
        ...(user?.role === "DRIVER" ? [{ label: "Delivery history", to: "/driver/history" }] : []),
        ...(ordersPath ? [{ label: "Orders", to: ordersPath }] : []),
        ...(user?.role === "ADMIN"
          ? [
              { label: "Deliveries", to: "/admin/deliveries" },
              { label: "Payments", to: "/admin/payments" },
              { label: "Shops", to: "/admin/shops" },
              { label: "Reviews", to: "/admin/reviews" },
              { label: "Users", to: "/admin/users" },
            ]
          : []),
      ]
    : [
        { label: "Login", to: "/login" },
        { label: "Register", to: "/register" },
      ];

  const handleLogout = () => {
    clearAuthData();
    setIsMenuOpen(false);
    navigate("/login");
  };

  const handleDrawerClose = () => {
    setIsMenuOpen(false);
  };

  useEffect(() => {
    if (lastPath.current !== location.pathname) {
      lastPath.current = location.pathname;
      setIsMenuOpen(false);
      document.getElementById("main-content")?.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMenuOpen) return;
    const dialog = dialogRef.current;
    dialog.showModal();
    closeRef.current?.focus();
    document.body.classList.add("drawer-open");
    return () => {
      dialog.close();
      document.body.classList.remove("drawer-open");
    };
  }, [isMenuOpen]);

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <header className="sticky top-0 z-20 border-b border-white/10 bg-ink/70 backdrop-blur-xl">
        <div className="shell flex items-center justify-between py-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setIsMenuOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-xl text-white transition hover:border-aqua/40 hover:bg-white/10"
              aria-label="Open navigation menu"
              aria-haspopup="dialog"
              aria-expanded={isMenuOpen}
              aria-controls="navigation-drawer"
            >
              ☰
            </button>

            <Link to="/" className="flex items-center gap-3 text-sm font-semibold tracking-[0.24em] text-aqua uppercase">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-white/10 text-lg text-mist">
                P
              </span>
              PressGo
            </Link>
          </div>

          <div className="flex items-center gap-3">
            {!authenticated ? (
              <nav className="hidden items-center gap-2 md:flex">
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      [
                        "rounded-full px-4 py-2 text-sm transition",
                        isActive
                          ? "bg-white/12 text-white"
                          : "text-slate-300 hover:bg-white/6 hover:text-white",
                      ].join(" ")
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </nav>
            ) : null}

            {authenticated ? <NotificationBell /> : null}
          </div>
        </div>
      </header>

      <dialog ref={dialogRef} id="navigation-drawer" aria-label="Navigation" onCancel={handleDrawerClose}
        className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none bg-transparent p-0 text-mist">
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="drawer-overlay absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
            onClick={handleDrawerClose}
          />

          <aside className="drawer-panel absolute left-0 top-0 flex h-full w-full max-w-sm flex-col overflow-y-auto border-r border-white/10 bg-slate-950/92 p-5 shadow-2xl shadow-slate-950/50 backdrop-blur-2xl sm:p-6">
            <div className="flex items-center justify-between">
              <Link to="/" onClick={handleDrawerClose} className="block">
                <h2 className="mt-2 text-2xl font-semibold text-white">
                  PressGo
                </h2>
              </Link>

              <button
                type="button"
                onClick={handleDrawerClose}
                className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-xl text-white transition hover:border-aqua/40 hover:bg-white/10"
                ref={closeRef}
                aria-label="Close navigation menu"
              >
                ×
              </button>
            </div>

            {authenticated ? (
              <div className="mt-8 rounded-[28px] border border-white/10 bg-white/5 p-5">
                <p className="text-sm text-slate-400">Signed in as</p>
                <h3 className="mt-2 text-xl font-semibold text-white">
                  {displayName}
                </h3>
                <p className="mt-2 text-sm text-slate-300">
                  {displayEmail}
                </p>
                <p className="mt-4">
                  <span className="inline-flex items-center rounded-full border border-aqua/30 bg-aqua/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.22em] text-aqua">
                    {displayRole}
                  </span>
                </p>
              </div>
            ) : null}

            <nav className="mt-8 flex flex-1 flex-col gap-3">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={handleDrawerClose}
                  className={({ isActive }) =>
                    [
                      "rounded-2xl border px-4 py-4 text-sm transition",
                      isActive
                        ? "border-aqua/30 bg-aqua/10 text-white"
                        : "border-white/10 bg-white/5 text-slate-300 hover:border-white/20 hover:bg-white/8 hover:text-white",
                    ].join(" ")
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            {authenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                className="mt-6 rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-left text-sm text-slate-300 transition hover:border-coral/40 hover:bg-white/8 hover:text-white"
              >
                Logout
              </button>
            ) : null}
          </aside>
      </dialog>
    </>
  );
}

export default Navbar;
