import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://127.0.0.1:8000",
  timeout: 45000, // online verification can take a few seconds
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("truthlens_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Expired / invalid token -> send the user back to the login screen
api.interceptors.response.use(
  (r) => r,
  (err) => {
    const url = err.config?.url || "";
    if ([401, 403].includes(err.response?.status) && !url.includes("/api/auth/")) {
      localStorage.removeItem("truthlens_token");
      window.location.reload();
    }
    return Promise.reject(err);
  }
);

export default api;
