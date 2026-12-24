/** 运行时模块对外唯一出口。 */
export { installedRuntimes } from "./model";

/** 跨模块取用本模块数据源的唯一入口（模块内部仍可直接 useSources()）。 */
export { useRuntimesSource } from "./use-runtimes-source";
