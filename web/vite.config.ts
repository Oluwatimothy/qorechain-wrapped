import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The public REST APIs send no CORS headers, so the browser reaches them through this
// proxy in development and through the same rewrites on Vercel (vercel.json).
const proxy = {
  "/lcd-main": { target: "https://api.qore.host", changeOrigin: true, rewrite: (p: string) => p.replace(/^\/lcd-main/, "") },
  "/lcd": { target: "https://api-testnet.qore.host", changeOrigin: true, rewrite: (p: string) => p.replace(/^\/lcd/, "") },
};

export default defineConfig({ plugins: [react()], server: { port: 5175, proxy }, preview: { proxy } });
