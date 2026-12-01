import { deferPolling } from "../utils/polling.js";
import axios from "axios";
import { clearAuthData, getToken } from "../utils/authStorage.js";

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5050/api",
  headers: {
    "Content-Type": "application/json",
  },
});

apiClient.interceptors.request.use((config) => {
  const token = getToken();

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

apiClient.interceptors.response.use(undefined, (error) => {
  if (error.response?.status === 429) deferPolling(error.response.headers?.["retry-after"]);
  const token = getToken();
  if (error.response?.status === 401 && token &&
      error.config?.headers?.Authorization === `Bearer ${token}`) {
    clearAuthData();
  }
  return Promise.reject(error);
});

export default apiClient;
