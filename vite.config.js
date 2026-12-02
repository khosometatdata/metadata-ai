import { defineConfig } from "vite";
import { resolve } from "node:path";
import { readdirSync } from "node:fs";

const htmlInputs = Object.fromEntries(
  readdirSync(resolve(__dirname, "."))
    .filter((file) => file.endsWith(".html"))
    .map((file) => [file.replace(/\.html$/, ""), resolve(__dirname, file)])
);

export default defineConfig({
  base: "./",
  build: {
    target: "es2022",
    outDir: "dist",
    sourcemap: true,
    rollupOptions: {
      input: htmlInputs
    }
  },
  server: {
    port: 3000
  }
});
