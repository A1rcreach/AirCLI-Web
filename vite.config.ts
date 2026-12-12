import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// 构建产物输出到 dist/，由 Go 侧通过 embed 嵌入二进制；Node 只在构建时使用。
// base 用相对路径，配合 hash 路由，网页挂在 CTL 服务的任意前缀下都无需服务端改写。
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    assetsInlineLimit: 0,
    // React + Radix + 路由的基础包约 520 kB（gzip 约 165 kB），业务模块实现时按路由拆分
    chunkSizeWarningLimit: 600,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/testing/setup.ts"],
    css: false,
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
