import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base adapté au déploiement GitHub Pages (nom du dépôt)
export default defineConfig({
  base: "/dictee-intervalles/",
  plugins: [react()],
});
