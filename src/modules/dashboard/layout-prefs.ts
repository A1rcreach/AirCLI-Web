import { STORAGE_KEYS, createStorageStore, jsonCodec, useStorageValue } from "../../primitive/storage";

/**
 * 独立看板前端本机偏好（时间窗口、节点筛选、刷新节拍、面板显示与排序）。
 * 严格仅经 src/primitive/storage 持久化在本机，绝不向后端发送未注册的 setting key。
 */

export const DASHBOARD_PREFS_STORAGE_KEY = STORAGE_KEYS.dashboardPrefs;

export const DASHBOARD_WINDOWS = [15, 60, 360, 1440] as const;
export type DashboardWindowMinutes = (typeof DASHBOARD_WINDOWS)[number];

export const DASHBOARD_REFRESH_OPTIONS = [0, 15, 30, 60] as const;
export type DashboardRefreshSec = (typeof DASHBOARD_REFRESH_OPTIONS)[number];

export const DEFAULT_PANEL_ORDER = ["telemetry", "nodes", "services", "certs", "alerts"] as const;
export type DashboardPanelId = (typeof DEFAULT_PANEL_ORDER)[number];

export interface DashboardPrefs {
  windowMinutes: DashboardWindowMinutes;
  /** "all" 表示全集群聚合，否则为具体 node_id */
  selectedNodeId: string;
  /** 0 表示关闭自动刷新 */
  refreshSec: DashboardRefreshSec;
  panelOrder: readonly DashboardPanelId[];
  hiddenPanels: readonly DashboardPanelId[];
}

export const DEFAULT_DASHBOARD_PREFS: DashboardPrefs = {
  windowMinutes: 15,
  selectedNodeId: "all",
  refreshSec: 30,
  panelOrder: DEFAULT_PANEL_ORDER,
  hiddenPanels: [],
};

const VALID_PANELS = new Set<string>(DEFAULT_PANEL_ORDER);
const VALID_WINDOWS = new Set<number>(DASHBOARD_WINDOWS);
const VALID_REFRESH = new Set<number>(DASHBOARD_REFRESH_OPTIONS);

function normalizePanelOrder(input: unknown): readonly DashboardPanelId[] {
  const seen = new Set<DashboardPanelId>();
  const out: DashboardPanelId[] = [];
  if (Array.isArray(input)) {
    for (const item of input) {
      if (typeof item === "string" && VALID_PANELS.has(item) && !seen.has(item as DashboardPanelId)) {
        const id = item as DashboardPanelId;
        seen.add(id);
        out.push(id);
      }
    }
  }
  for (const id of DEFAULT_PANEL_ORDER) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

function normalizeHiddenPanels(input: unknown): readonly DashboardPanelId[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<DashboardPanelId>();
  const out: DashboardPanelId[] = [];
  for (const item of input) {
    if (typeof item === "string" && VALID_PANELS.has(item) && !seen.has(item as DashboardPanelId)) {
      const id = item as DashboardPanelId;
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function parsePrefs(parsed: unknown): DashboardPrefs | undefined {
    if (!parsed || typeof parsed !== "object") return undefined;
    const obj = parsed as Record<string, unknown>;
    const windowMinutes =
      typeof obj.windowMinutes === "number" && VALID_WINDOWS.has(obj.windowMinutes)
        ? (obj.windowMinutes as DashboardWindowMinutes)
        : DEFAULT_DASHBOARD_PREFS.windowMinutes;
    const selectedNodeId =
      typeof obj.selectedNodeId === "string" && obj.selectedNodeId.trim()
        ? obj.selectedNodeId.trim()
        : DEFAULT_DASHBOARD_PREFS.selectedNodeId;
    const refreshSec =
      typeof obj.refreshSec === "number" && VALID_REFRESH.has(obj.refreshSec)
        ? (obj.refreshSec as DashboardRefreshSec)
        : DEFAULT_DASHBOARD_PREFS.refreshSec;
    return {
      windowMinutes,
      selectedNodeId,
      refreshSec,
      panelOrder: normalizePanelOrder(obj.panelOrder),
      hiddenPanels: normalizeHiddenPanels(obj.hiddenPanels),
    };
}

const prefsStore = createStorageStore<DashboardPrefs>({
  key: DASHBOARD_PREFS_STORAGE_KEY,
  fallback: DEFAULT_DASHBOARD_PREFS,
  codec: jsonCodec({ validate: parsePrefs }),
});

export function readDashboardPrefs(): DashboardPrefs {
  return prefsStore.get();
}

function writeDashboardPrefs(next: DashboardPrefs): void {
  prefsStore.set(next);
}

export function updateDashboardPrefs(patch: Partial<DashboardPrefs>): DashboardPrefs {
  const cur = readDashboardPrefs();
  const next: DashboardPrefs = {
    windowMinutes: patch.windowMinutes ?? cur.windowMinutes,
    selectedNodeId: patch.selectedNodeId ?? cur.selectedNodeId,
    refreshSec: patch.refreshSec ?? cur.refreshSec,
    panelOrder: patch.panelOrder ? normalizePanelOrder(patch.panelOrder) : cur.panelOrder,
    hiddenPanels: patch.hiddenPanels ? normalizeHiddenPanels(patch.hiddenPanels) : cur.hiddenPanels,
  };
  writeDashboardPrefs(next);
  return next;
}

export function toggleDashboardPanel(panelId: DashboardPanelId): DashboardPrefs {
  const cur = readDashboardPrefs();
  const hidden = new Set(cur.hiddenPanels);
  if (hidden.has(panelId)) hidden.delete(panelId);
  else hidden.add(panelId);
  return updateDashboardPrefs({ hiddenPanels: [...hidden] });
}

export function moveDashboardPanel(panelId: DashboardPanelId, direction: "up" | "down"): DashboardPrefs {
  const cur = readDashboardPrefs();
  const list = [...cur.panelOrder];
  const idx = list.indexOf(panelId);
  if (idx < 0) return cur;
  const target = direction === "up" ? idx - 1 : idx + 1;
  if (target < 0 || target >= list.length) return cur;
  const a = list[idx];
  const b = list[target];
  if (!a || !b) return cur;
  list[idx] = b;
  list[target] = a;
  return updateDashboardPrefs({ panelOrder: list });
}

export function resetDashboardPrefs(): DashboardPrefs {
  writeDashboardPrefs(DEFAULT_DASHBOARD_PREFS);
  return DEFAULT_DASHBOARD_PREFS;
}

export function subscribeDashboardPrefs(listener: () => void): () => void {
  return prefsStore.subscribe(listener);
}

export function useDashboardPrefs(): DashboardPrefs {
  return useStorageValue(prefsStore);
}

/** 仅用于测试重置内存缓存 */
export function _resetDashboardPrefsCacheForTest(): void {
  prefsStore.reload();
}
