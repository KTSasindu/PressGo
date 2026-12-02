import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ command, mode }) => {
  if (command === "build" && process.env.VERCEL === "1") {
    const { VITE_API_URL } = loadEnv(mode, process.cwd(), "VITE_");
    const url = URL.canParse(VITE_API_URL) ? new URL(VITE_API_URL) : null;
    if (url?.protocol !== "https:" || url.username || url.password ||
        url.pathname.replace(/\/$/, "") !== "/api" || url.search || url.hash) {
      throw new Error("Set VITE_API_URL to the HTTPS backend origin followed by /api.");
    }
  }
  return { plugins: [react()], server: { port: 5173 } };
});
