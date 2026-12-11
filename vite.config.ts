import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 构建产物输出到 dist/，由 Go 侧通过 embed 嵌入二进制；Node 只在构建时使用。
export default defineConfig({
  plugins: [react()],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
