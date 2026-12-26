import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";

// 路由库只能在 src/navigation/ 与 src/routing/ 里引用；全仓禁止 react-router
const ROUTER_LIBS = {
  group: ["@tanstack/react-router", "@tanstack/react-router/*", "@tanstack/router-*", "/react-router", "/react-router/*", "/react-router-dom"],
  message: "路由库只能在 src/navigation/ 与 src/routing/ 里引用，其他代码用 src/navigation 的接口。",
};
// 别处只能经 src/navigation/index.ts 使用导航原语；src/routing 只允许入口用 RouterHost、测试用 testing
const ROUTING_INTERNALS = {
  group: [
    "**/routing/*",
    "!**/routing/testing",
    "!**/routing/RouterHost",
    "**/routing/routes/**",
    "**/navigation/*",
    "!**/navigation/index",
  ],
  message: "只经 src/navigation/index.ts 使用导航接口；src/routing/ 为 L4 路由装配层，仅入口与测试可用。",
};
const NO_BAG_DIRS = {
  group: ["**/common/**", "**/utils/**", "**/helpers/**", "**/misc/**", "**/shared/**"],
  message: "按语义命名目录，不建 common、utils 一类的杂物目录。",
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
          patterns: [NO_BAG_DIRS, ROUTER_LIBS, ROUTING_INTERNALS],
        },
      ],
    },
  },
  {
    // L0 primitive 生产代码对外零依赖
    files: ["src/primitive/**/*.{ts,tsx}"],
    ignores: ["src/primitive/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            NO_BAG_DIRS,
            ROUTER_LIBS,
            {
              group: [
                "**/runtime", "**/runtime/**",
                "**/brand", "**/brand/**",
                "**/control", "**/control/**",
                "**/settings", "**/settings/**",
                "**/theme", "**/theme/**", "!./theme", "!./theme/**", "!../theme", "!../theme/**",
                "**/i18n", "**/i18n/**",
                "**/components", "**/components/**",
                "**/domain-ui", "**/domain-ui/**",
                "**/layout", "**/layout/**", "!./layout", "!./layout/**",
                "**/modules", "**/modules/**",
                "**/ports", "**/ports/**",
                "**/app", "**/app/**",
                "**/routing", "**/routing/**",
              ],
              message: "L0 src/primitive/ 必须保持领域无关且对外零依赖。",
            },
            {
              group: ["react", "react/*", "react-dom", "react-dom/*", "gsap", "gsap/*", "motion", "motion/*", "@tanstack/react-query"],
              message: "L0 src/primitive/ 必须保持 100% 零框架纯 TypeScript，React/GSAP/Motion 运行时请放 src/runtime/。",
            },
          ],
        },
      ],
    },
  },
  {
    // L1 runtime 运行时引擎层不得依赖任何业务内核或上层 UI/模块
    files: ["src/runtime/**/*.{ts,tsx}"],
    ignores: ["src/runtime/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            NO_BAG_DIRS,
            ROUTER_LIBS,
            {
              group: [
                "**/i18n", "**/i18n/**",
                "**/contract", "**/contract/**",
                "**/access", "**/access/**",
                "**/control", "**/control/**",
                "**/navigation", "**/navigation/**",
                "**/node-scope", "**/node-scope/**",
                "**/session", "**/session/**",
                "**/events", "**/events/**",
                "**/settings", "**/settings/**",
                "**/brand", "**/brand/**",
                "**/api", "**/api/**",
                "**/theme", "**/theme/**", "!../primitive/theme", "!../primitive/theme/**", "!../../primitive/theme", "!../../primitive/theme/**",
                "**/components", "**/components/**",
                "**/domain-ui", "**/domain-ui/**",
                "**/layout", "**/layout/**",
                "**/modules", "**/modules/**",
                "**/ports", "**/ports/**",
                "**/app", "**/app/**",
                "**/routing", "**/routing/**",
              ],
              message: "L1 src/runtime/ 仅承载领域无关的 React/动效/性能/声景运行时引擎，禁止依赖业务内核或上层模块。",
            },
          ],
        },
      ],
    },
  },
  {
    // L1 settings 纯偏好仓不得依赖 UI 组件层、主题、国际化或上层模块
    files: ["src/settings/**/*.{ts,tsx}"],
    ignores: ["src/settings/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            NO_BAG_DIRS,
            ROUTER_LIBS,
            {
              group: [
                "**/components", "**/components/**",
                "**/theme", "**/theme/**",
                "**/i18n", "**/i18n/**",
                "**/access", "**/access/**",
                "**/layout", "**/layout/**",
                "**/modules", "**/modules/**",
                "**/app", "**/app/**",
                "**/routing", "**/routing/**",
              ],
              message: "L1 src/settings/ 仅承载纯偏好状态与存储，UI 控件请放在 src/modules/settings-ui/。",
            },
          ],
        },
      ],
    },
  },
  {
    // L2 components 全量通用组件库纯洁性：禁止耦合 i18n / settings / theme / contract / domain-ui 及任何业务或宿主层
    files: ["src/components/**/*.{ts,tsx}"],
    ignores: ["src/components/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            NO_BAG_DIRS,
            ROUTER_LIBS,
            {
              group: [
                "**/i18n", "**/i18n/**",
                "**/settings", "**/settings/**",
                "**/theme", "**/theme/**",
                "**/contract", "**/contract/**",
                "**/access", "**/access/**",
                "**/control", "**/control/**",
                "**/node-scope", "**/node-scope/**",
                "**/navigation", "**/navigation/**",
                "**/routing", "**/routing/**",
                "**/modules", "**/modules/**",
                "**/app", "**/app/**",
                "**/brand", "**/brand/**",
                "**/api", "**/api/**",
                "**/events", "**/events/**",
                "**/session", "**/session/**",
                "**/ports", "**/ports/**",
                "**/layout", "**/layout/**",
                "**/domain-ui", "**/domain-ui/**",
              ],
              message: "src/components/ 全量通用组件库必须保持领域无关，业务复合件请放 src/domain-ui/。",
            },
          ],
        },
      ],
    },
  },
  {
    // 数据内核（access / events / session）不得反向依赖 UI 组件层或上层模块
    files: ["src/access/**/*.{ts,tsx}", "src/events/**/*.{ts,tsx}", "src/session/**/*.{ts,tsx}"],
    ignores: ["src/access/**/*.test.{ts,tsx}", "src/events/**/*.test.{ts,tsx}", "src/session/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            NO_BAG_DIRS,
            ROUTER_LIBS,
            ROUTING_INTERNALS,
            {
              group: [
                "**/components", "**/components/**",
                "**/domain-ui", "**/domain-ui/**",
                "**/layout", "**/layout/**",
                "**/modules", "**/modules/**",
                "**/app", "**/app/**",
                "**/routing", "**/routing/**",
              ],
              message: "数据内核（access / events / session）仅承载纯状态/权限/协议逻辑，视图组件请放 src/domain-ui/。",
            },
          ],
        },
      ],
    },
  },
  {
    // L3 modules 禁止向上依赖 L4 app 或 routing
    files: ["src/modules/**/*.{ts,tsx}"],
    ignores: ["src/modules/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            NO_BAG_DIRS,
            ROUTER_LIBS,
            ROUTING_INTERNALS,
            {
              group: ["**/app", "**/app/**", "**/routing", "**/routing/**"],
              message: "L3 src/modules/ 禁止向上依赖 L4 app/ 或 routing/，请经 L2 src/ports 与 src/navigation 获取能力。",
            },
          ],
        },
      ],
    },
  },
  {
    // 导航与路由层：唯一可以引用 TanStack Router 的目录
    files: ["src/navigation/**/*.{ts,tsx}", "src/routing/**/*.{ts,tsx}"],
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
