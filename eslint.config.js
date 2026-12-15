import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";

// 路由库只能在 src/routing/ 里引用；全仓禁止 react-router
const ROUTER_LIBS = {
  group: ["@tanstack/react-router", "@tanstack/react-router/*", "@tanstack/router-*", "/react-router", "/react-router/*", "/react-router-dom"],
  message: "路由库只能在 src/routing/ 里引用，其他代码用 src/routing 的接口（platform.md 第 5 节）。",
};
// 别处只能引用 src/routing 的 index（测试另可用 routing/testing、入口另可用 routing/RouterHost）
const ROUTING_INTERNALS = {
  group: ["**/routing/*", "!**/routing/index", "!**/routing/testing", "!**/routing/RouterHost", "**/routing/routes/**"],
  message: "只经 src/routing/index.ts 使用路由层。",
};

export default tseslint.config(
  { ignores: ["dist", "node_modules", "coverage", "src/routing/routeTree.gen.ts", "src/contract/contract.ts", "src/contract/cli.ts", "src/brand/engine/*.js"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    files: ["src/**/*.{ts,tsx}"],
    languageOptions: { globals: globals.browser },
    plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["error", { allowConstantExport: true }],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["**/common/**", "**/utils/**", "**/helpers/**", "**/misc/**", "**/shared/**"],
              message: "按语义命名目录，不建 common、utils 一类的杂物目录。",
            },
            ROUTER_LIBS,
            ROUTING_INTERNALS,
          ],
        },
      ],
    },
  },
  {
    // 路由层：唯一可以引用路由库的目录
    files: ["src/routing/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: [{ name: "react-router", message: "仓库只用 TanStack Router。" }, { name: "react-router-dom", message: "仓库只用 TanStack Router。" }] }],
    },
  },
  {
    // vite.config.ts 只经 src/routing/vite.ts 接入路由插件
    files: ["*.config.{js,ts}"],
    rules: { "no-restricted-imports": ["error", { patterns: [ROUTER_LIBS] }] },
  },
  {
    // 测试与路由文件不是组件模块，不参与热更新边界检查
    files: ["src/**/*.test.{ts,tsx}", "src/testing/**", "src/routing/routes/**", "src/routing/testing.tsx", "src/routing/RouterHost.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // 截图脚本里 page.evaluate 的回调在浏览器中运行，所以同时需要 node 与 browser 全局
    files: ["scripts/**/*.mjs", "*.config.{js,ts}"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);
