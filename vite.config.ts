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
    // 路由按文件懒加载（路由插件 autoCodeSplitting）；第三方库按“更新频率相近”分组成稳定的块，应用改了它们的缓存不失效，
    // 入口块只剩应用自己的公共部分。警告阈值用 Vite 默认的 500 kB：任何一块超过它都该继续拆。
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "vendor-react", test: /node_modules\/(?:react|react-dom|scheduler)\// },
            { name: "vendor-router", test: /node_modules\/@tanstack\/(?:react-router|router-core|history)\// },
            { name: "vendor-query", test: /node_modules\/@tanstack\/(?:react-query|query-core)\// },
            { name: "vendor-motion", test: /node_modules\/(?:motion|framer-motion)\// },
            { name: "vendor-gsap", test: /node_modules\/gsap\// },
            { name: "vendor-number-flow", test: /node_modules\/(?:@number-flow|number-flow)\// },
            { name: "vendor-charts", test: /node_modules\/(?:echarts|zrender)\// },
            { name: "vendor-geo", test: /node_modules\/(?:d3-geo|d3-array|topojson-client|world-atlas)\// },
            { name: "vendor-cobe", test: /node_modules\/cobe\// },
            { name: "vendor-radix", test: /node_modules\/(?:@radix-ui|radix-ui|@floating-ui|aria-hidden|react-remove-scroll|react-remove-scroll-bar|react-style-singleton|use-callback-ref|use-sidecar|get-nonce|tslib)\// },
            { name: "vendor-icons", test: /node_modules\/lucide-react\// },
            { name: "vendor", test: /node_modules\// },
          ],
        },
      },
    },
  },
  test: {
    environment: "jsdom",
    pool: "threads",
    isolate: false,
    maxWorkers: 1,
    testTimeout: 15000,
    setupFiles: ["./src/testing/setup.ts"],
    css: false,
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
