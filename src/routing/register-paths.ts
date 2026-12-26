import type { FileRoutesByTo } from "./routeTree.gen";

declare module "../navigation/paths" {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface RegisteredRoutePaths extends FileRoutesByTo {}
}
