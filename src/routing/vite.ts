import { tanstackRouter } from "@tanstack/router-plugin/vite";

/** 路由层的构建插件：文件式路由目录与生成的路由树都在 src/routing/ 里；vite.config.ts 只经这里接入。 */
export function routingVitePlugin() {
  return tanstackRouter({
    target: "react",
    autoCodeSplitting: true,
    routesDirectory: "src/routing/routes",
    generatedRouteTree: "src/routing/routeTree.gen.ts",
    quoteStyle: "double",
  });
}
