import type { MessageKey } from "../../i18n/locale";
import type { DashboardPanelId, DashboardWindowMinutes } from "./layout-prefs";

export function fmtClock(tsMs: number): string {
  const d = new Date(tsMs);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

export function fmtWindowLabel(m: DashboardWindowMinutes): string {
  return m < 60 ? `${m}m` : `${m / 60}h`;
}

/** 面板 id → 标题文案键（控制条布局菜单与面板共用） */
export const PANEL_TITLE_KEYS: Record<DashboardPanelId, MessageKey> = {
  telemetry: "dashboard.panel.telemetry",
  nodes: "dashboard.panel.nodes",
  services: "dashboard.panel.services",
  certs: "dashboard.panel.certs",
  alerts: "dashboard.panel.alerts",
};

