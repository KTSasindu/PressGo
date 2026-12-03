const TOKEN_KEY = "pressgo_token";
const USER_KEY = "pressgo_user";

export const dashboardPaths = {
  ADMIN: "/admin/dashboard",
  LAUNDRY_OWNER: "/owner/dashboard",
  CUSTOMER: "/customer/dashboard",
  DRIVER: "/driver/dashboard",
};

const sessionChanged = () => window.dispatchEvent(new Event("pressgo-session"));

export const subscribeSession = (listener) => {
  window.addEventListener("storage", listener);
  window.addEventListener("pressgo-session", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("pressgo-session", listener);
  };
};

export const saveAuthData = (token, user) => {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  sessionChanged();
};

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export const getStoredUser = () => localStorage.getItem(USER_KEY);

export const getUser = () => {
  const rawUser = localStorage.getItem(USER_KEY);

  if (!rawUser) {
    return null;
  }

  try {
    return JSON.parse(rawUser);
  } catch {
    return null;
  }
};

export const clearAuthData = () => {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionChanged();
};

export const isAuthenticated = () => Boolean(getToken() && Object.hasOwn(dashboardPaths, getUser()?.role));
