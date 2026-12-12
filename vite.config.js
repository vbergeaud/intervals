import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// base relative "./" : compatible Capacitor (app mobile) et GitHub Pages (sous-chemin /intervals/)
export default defineConfig({
  base: "./",
  plugins: [react()],
});
