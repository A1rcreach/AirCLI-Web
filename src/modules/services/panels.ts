import type { ExtComposeShowResult, ExtKubeHPAResult, ExtKubeHistoryResult, ExtKubePodsResult, ExtKubeRelatedResult, ExtLogsExportResult, ExtTopResult } from "../../contract/contract";

/** 表格单元格：布尔和时间由页面按语言写（是 / 否、本地时间），别的原样 */
export type PanelCell = string | number | boolean | Date;

/** 表头：后端自带的文字原样显示；{ key } 是页面里 panel.<面板 id>.col.<key> 的文案 */
export type PanelColumn = string | { key: string };

/**
 * 面板内容（按种类）：table 是表头加行，kv 是一组 键 → 值（键写成 panel.<面板 id>.<key> 的文案），
 * logs 是整段文本（cut：超过后端上限被截断）
 */
export type PanelData =
  | { kind: "table"; columns: readonly PanelColumn[]; rows: readonly (readonly PanelCell[])[] }
  | { kind: "kv"; items: readonly { key: string; value: string | number }[] }
  | { kind: "logs"; text: string; cut: boolean };

const when = (iso: string): Date | string => (Number.isFinite(Date.parse(iso)) && Date.parse(iso) > 0 ? new Date(iso) : "");

/**
 * 每个扩展读的结果怎样整理成面板内容。契约给了每个读的结果类型，但还没有把字段说明交给前端（后端的下一批会导出），
 * 所以前端按读 op 认得这几个；没有整理函数的读，它的面板不出现。
 */
export const PANEL_READERS: Readonly<Record<string, (result: never) => PanelData>> = {
  "service.ext.docker.top": (r: ExtTopResult): PanelData => ({ kind: "table", columns: r.titles ?? [], rows: r.processes ?? [] }),
  "service.ext.docker.compose.show": (r: ExtComposeShowResult): PanelData => ({
    kind: "table",
    columns: ["service", "container", "status", "health", "image", "id"].map((key) => ({ key })),
    rows: (r.members ?? []).map((m) => [m.service, m.container, m.status, m.health ?? "", m.image, m.id.slice(0, 12)]),
  }),
  "service.ext.docker.logs.export": (r: ExtLogsExportResult): PanelData => ({ kind: "logs", text: r.text ?? "", cut: r.cut ?? false }),
  "service.ext.kube.pods": (r: ExtKubePodsResult): PanelData => ({
    kind: "table",
    columns: ["name", "phase", "ready", "restarts", "waiting", "node", "ip", "started"].map((key) => ({ key })),
    rows: (r.pods ?? []).map((p) => [p.name, p.phase, p.ready, p.restarts, p.waiting ?? "", p.node, p.ip, when(p.started_at)]),
  }),
  "service.ext.kube.related": (r: ExtKubeRelatedResult): PanelData => ({
    kind: "table",
    columns: ["kind", "name", "detail"].map((key) => ({ key })),
    rows: [
      ...(r.services ?? []).map((x) => ["Service", x.name, x.detail]),
      ...(r.ingresses ?? []).map((x) => ["Ingress", x.name, x.detail]),
      ...(r.config_maps ?? []).map((x) => ["ConfigMap", x.name, x.detail]),
      ...(r.secrets ?? []).map((x) => ["Secret", x.name, x.detail]),
    ],
  }),
  "service.ext.kube.history": (r: ExtKubeHistoryResult): PanelData => ({
    kind: "table",
    columns: ["revision", "images", "created", "current"].map((key) => ({ key })),
    rows: (r.revisions ?? []).map((v) => ["#" + v.revision, (v.images ?? []).join(", "), when(v.created), v.current]),
  }),
  "service.ext.kube.hpa": (r: ExtKubeHPAResult): PanelData => ({
    kind: "kv",
    items: [
      { key: "name", value: r.name },
      { key: "min", value: r.min },
      { key: "max", value: r.max },
      { key: "current", value: r.current },
      { key: "desired", value: r.desired },
    ],
  }),
};
