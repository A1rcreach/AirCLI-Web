import { PHASES } from "../services/public";
import type { Phase } from "../services/public";
import { includesLiteral } from "../../primitive/includes-literal";

/** 节点上报的库存摘要里的一个服务（后端 inventory_json.services[]） */
export type InventoryService = {
  name: string;
  /** 服务目录所在的服务根与分组；没有服务目录的（收养的容器等）为空 */
  home: string;
  group: string;
  runtime: string;
  origin: string;
  installed: boolean;
  /** 可省略；缺省为空串 */
  phase: string;
  /** 可省略；缺省为空数组 */
  ports: number[];
};

export type InventoryParse = { ok: true; services: InventoryService[] } | { ok: false };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * 解析节点库存摘要：对象，含 services 数组，每项有 name、runtime、origin（字符串）与 installed（布尔），
 * 可选 home、group、phase（字符串）与 ports（整数数组）。任何一处不符即视为无法解析。
 */
export function parseInventory(raw: string): InventoryParse {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { ok: false };
  }
  if (!isRecord(value) || !Array.isArray(value.services)) return { ok: false };
  const services: InventoryService[] = [];
  for (const item of value.services) {
    if (!isRecord(item)) return { ok: false };
    const { name, home, group, runtime, origin, installed, phase, ports } = item;
    if (typeof name !== "string" || typeof runtime !== "string" || typeof origin !== "string" || typeof installed !== "boolean") {
      return { ok: false };
    }
    if ([home, group, phase].some((v) => v !== undefined && typeof v !== "string")) return { ok: false };
    if (ports !== undefined && !(Array.isArray(ports) && ports.every((p) => typeof p === "number" && Number.isInteger(p)))) return { ok: false };
    services.push({ name, home: typeof home === "string" ? home : "", group: typeof group === "string" ? group : "", runtime, origin, installed, phase: typeof phase === "string" ? phase : "", ports: (ports as number[] | undefined) ?? [] });
  }
  return { ok: true, services };
}

/** 相位缺失或不认识时按「未知」显示，与服务列表一致 */
export function inventoryPhase(phase: string): Phase {
  return includesLiteral(PHASES, phase) ? phase : "unknown";
}
