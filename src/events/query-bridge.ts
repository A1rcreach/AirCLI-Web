import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useEventStream } from "./events-context";
import { useEventStatus } from "./hooks";
import { matchHostDomain, matchKey, queryKeys, queryMatchers, type QueryMatcher } from "../api/keys";
import type { ControlEvent } from "../control";

const COALESCE_MS = 250;

/** 一条失效规则：同一 bucket 的事件在 250ms 内合并为一次失效。 */
interface InvalidationRule {
  readonly bucket: string;
  readonly match: QueryMatcher;
}

const rule = (bucket: string, match: QueryMatcher): InvalidationRule => ({ bucket, match });

const hub = queryMatchers.hubDomain;
const overview = rule("hub:overview", hub("overview"));
const serviceLists = rule("host:services:lists", queryMatchers.hostServiceLists);
const dashboardServices = rule("host:dashboard:services", queryMatchers.hostDashboardServices);
const dashboardFindings = rule("hub:dashboard:findings", matchKey(queryKeys.hub.dashboard.findings));

type RuleTable = Readonly<Record<string, (subject: string) => readonly InvalidationRule[]>>;

/** 精确 kind 优先匹配（用于与同前缀其他事件语义不同的事件）。 */
const EXACT_RULES: RuleTable = {
  "host.runtime_changed": () => [rule("host:runtimes", queryMatchers.hostRuntimes)],
};

/** kind 前缀（第一个 . 之前）匹配。 */
const PREFIX_RULES: RuleTable = {
  service: (subject) =>
    subject
      ? [serviceLists, rule(`host:services:detail:${subject}`, queryMatchers.hostServiceDetail(subject)), dashboardServices, overview]
      : [serviceLists, dashboardServices, overview],
  // systemd 单元状态变化：服务清单与详情（含 unit 子资源）
  unit: () => [rule("host:services", queryMatchers.hostServices), rule("host:dashboard:services", queryMatchers.hostDashboardServices)],
  monitor: () => [
    rule("host:discovery", queryMatchers.hostDiscovery),
    rule("host:service-alerts", queryMatchers.hostServiceAlerts),
    dashboardFindings,
    overview,
  ],
  discovery: () => [
    rule("host:discovery:pending", queryMatchers.hostDiscoveryPending),
    rule("host:services:candidates", matchHostDomain("services", (k) => k[3] === "candidates")),
  ],
  runtime: () => [rule("host:runtimes", queryMatchers.hostRuntimes)],
  node: () => [
    rule("hub:fleet", hub("fleet")),
    rule("hub:sync-restore", hub("sync-restore")),
    rule("hub:dashboard:nodes", matchKey(queryKeys.hub.dashboard.nodes)),
    overview,
  ],
  gateway: () => [rule("host:sites", queryMatchers.hostSites), overview],
  cert: () => [rule("host:certs", queryMatchers.hostCerts), rule("hub:certs", hub("certs")), rule("hub:dashboard:certs", matchKey(queryKeys.hub.dashboard.certs)), overview],
  jit: () => [rule("hub:jit", hub("jit"))],
  sso: () => [rule("hub:sso", hub("sso"))],
  identity: () => [rule("hub:identity", hub("identity"))],
  access: () => [rule("hub:identity", hub("identity"))],
  audit: () => [rule("hub:audit", hub("audit")), rule("hub:dashboard:audit", matchKey(queryKeys.hub.dashboard.audit))],
  system: () => [rule("host:system", queryMatchers.hostSystem), overview],
  control: () => [rule("host:system", queryMatchers.hostSystem), overview],
  host_user: () => [rule("host:users", queryMatchers.hostUsers)],
  group: () => [rule("host:groups", queryMatchers.hostGroups)],
  sshkey: (subject) =>
    subject
      ? [rule(`host:users:keys:${subject}`, queryMatchers.hostUserKeys(subject)), rule(`host:users:detail:${subject}`, queryMatchers.hostUserDetail(subject))]
      : [rule("host:users", queryMatchers.hostUsers)],
  sshd: () => [rule("host:sshd", queryMatchers.hostSshd)],
};

/**
 * 事件 kind → 精准失效规则表（唯一映射来源）。
 * 每条规则只命中真正受该事件影响的查询：宿主机域按「任意节点 + 域 + 子资源」匹配，
 * 控制面按 hub 域匹配；绝不整体刷新 ["host"] 缓存树。未登记的事件不触发任何失效。
 */
export function invalidationRulesFor(ev: Pick<ControlEvent, "kind" | "subject">): readonly InvalidationRule[] {
  const exact = EXACT_RULES[ev.kind];
  if (exact) return exact(ev.subject);
  const dot = ev.kind.indexOf(".");
  const prefix = dot === -1 ? ev.kind : ev.kind.slice(0, dot);
  return PREFIX_RULES[prefix]?.(ev.subject) ?? [];
}

/**
 * 全站唯一 SSE → TanStack Query 精准失效桥接器：
 * 1. 按规则 bucket 做 250ms 防抖合并，避免高频连发事件（如服务重启周期）引起请求风暴；
 * 2. 按 subject 精准失效（service.* 事件只失效服务清单与对应服务详情，不干扰其他服务详情）；
 * 3. 监听 SSE 重连（reconnecting → live）时自动补偿刷新所有活跃查询。
 */
export function EventQueryBridge() {
  const stream = useEventStream();
  const status = useEventStatus();
  const qc = useQueryClient();
  const prevStatus = useRef(status);

  useEffect(() => {
    if (!stream) return;
    const pending = new Map<string, ReturnType<typeof setTimeout>>();

    const schedule = ({ bucket, match }: InvalidationRule) => {
      if (pending.has(bucket)) return;
      const timer = setTimeout(() => {
        pending.delete(bucket);
        void qc.invalidateQueries({ predicate: match });
      }, COALESCE_MS);
      pending.set(bucket, timer);
    };

    const unsub = stream.subscribe((ev: ControlEvent) => {
      for (const r of invalidationRulesFor(ev)) schedule(r);
    });

    return () => {
      unsub();
      for (const timer of pending.values()) clearTimeout(timer);
      pending.clear();
    };
  }, [stream, qc]);

  useEffect(() => {
    if (prevStatus.current === "reconnecting" && status === "live") {
      void qc.invalidateQueries({ refetchType: "active" });
    }
    prevStatus.current = status;
  }, [status, qc]);

  return null;
}
