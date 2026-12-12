import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";

export default tseslint.config(
  { ignores: ["dist", "node_modules", "coverage"] },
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
          ],
        },
      ],
    },
  },
  {
    // 测试与路由表不是组件模块，不参与热更新边界检查
    files: ["src/**/*.test.{ts,tsx}", "src/testing/**", "src/app/router.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // 截图脚本里 page.evaluate 的回调在浏览器中运行，所以同时需要 node 与 browser 全局
    files: ["scripts/**/*.mjs", "*.config.{js,ts}"],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
);
