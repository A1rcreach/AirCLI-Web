import { useContext, useEffect, useSyncExternalStore } from "react";
import type { Command } from "./command";
import { CommandBusContext } from "./context";
import type { CommandBusStore } from "./store";

function useBus(): CommandBusStore {
  const bus = useContext(CommandBusContext);
  if (!bus) throw new Error("命令总线 Hook 必须在 CommandBusProvider 内使用");
  return bus;
}

/**
 * 声明式登记一组上下文命令：挂载时注册、命令变化时更新、卸载时自动注销。
 * @param id 贡献者唯一标识（如 "shell"、"host:services"）
 * @param order 合并顺序，越小越靠前
 */
export function useRegisterCommands(id: string, commands: readonly Command[], order = 0): void {
  const bus = useBus();
  useEffect(() => {
    bus.register(id, commands, order);
  }, [bus, id, commands, order]);
  useEffect(() => () => bus.unregister(id), [bus, id]);
}

/** 读取当前汇总后的全部命令（命令面板使用）。 */
export function useRegisteredCommands(): readonly Command[] {
  const bus = useContext(CommandBusContext);
  if (!bus) throw new Error("命令总线 Hook 必须在 CommandBusProvider 内使用");
  return useSyncExternalStore(bus.subscribe, bus.getSnapshot, bus.getSnapshot);
}
