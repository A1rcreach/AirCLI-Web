import { createContext, useContext } from "react";
import type { AccessStore } from "../access";
import type { AppClient } from "../api";
import type { ContractGuard, EventStream, TelemetryStream } from "../control";
import type { NodeScopeStore } from "../node-scope";
import type { SessionSource } from "../session";
import type { SettingSource } from "../settings";

/**
 * 依赖倒置数据源注册表（Ports & Adapters / Open-Closed Declaration Merging）：
 * - L2 src/ports/ 仅声明平台底座端口，绝不反向依赖 L3 modules/ 或 L4 app/；
 * - 各业务模块在 L3 src/modules/<domain>/source.ts 中向下通过 module augmentation 注册自己的领域源接口；
 * - L4 src/app/sources.ts 作为组合根实现完整 AppSources，编译期严格校验全部端口无一遗漏。
 */
export interface AppSourceRegistry {
  /** 统一类型安全客户端 */
  client: AppClient;
  /** 全局目标节点作用域（X-AirCreach-Node） */
  nodeScope: NodeScopeStore;
  /** 宿主机实时遥测流（GET /api/nodes/telemetry/stream） */
  telemetry: TelemetryStream;
  /** 前后端契约指纹的核对（应用最外层的契约门用） */
  contract: ContractGuard;
  /** 运行时事件推送（GET /api/events），整个应用一条流 */
  events: EventStream;
  access: AccessStore;
  settings: SettingSource;
  session: SessionSource;
}

export type AppSources = AppSourceRegistry;

export const AppSourcesContext = createContext<AppSources | null>(null);

/** 唯一的数据源容器访问入口。 */
export function useSources(): AppSources {
  const ctx = useContext(AppSourcesContext);
  if (!ctx) throw new Error("useSources must be used within AppProviders");
  return ctx;
}

/** 按端口键读取单个领域数据源（强类型泛型索引）。 */
export function useSource<K extends keyof AppSourceRegistry>(key: K): AppSourceRegistry[K] {
  return useSources()[key];
}
