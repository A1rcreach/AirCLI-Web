import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { routingVitePlugin } from "./src/routing/vite";
import { contractVitePlugin } from "./src/control/vite";

// 构建产物输出到 dist/，由 Go 侧通过 embed 嵌入二进制；Node 只在构建时使用。
// 产物根目录另有 contract-fingerprint.txt（构建所用契约的指纹），后端 websync 同步前比对。
// 浏览器 history 路由，网页只挂在站点根路径，base 固定为 "/"；CTL 对页面路径回退到 index.html（platform.md 第 4 节）。
export default defineConfig({
  plugins: [routingVitePlugin(), react(), tailwindcss(), contractVitePlugin()],
  base: "/",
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
