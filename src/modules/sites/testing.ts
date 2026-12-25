import { ControlError } from "../../control";
import type {
  ConfigDiffPlan,
  ConfigHistoryResult,
  ConfigVersionResult,
  GatewayApplyParams,
  GatewayHistoryParams,
  GatewayPreviewParams,
  GatewayRollbackParams,
} from "../../contract/contract";
import type { GatewaySite, GatewaySource, GatewayStatus } from "./source";

export function gatewayStatus(p: Partial<GatewayStatus> = {}): GatewayStatus {
  return {
    phase: "running",
    generation: 3,
    pid: 4242,
    startedAt: 1_766_000_000,
    restarts: 0,
    retryAt: 0,
    lastExit: "",
    sandbox: "landlock ABI 6",
    sites: 2,
    certs: [{ name: "web", target: "/var/lib/airctl/place/web/g2", fingerprint: "ab".repeat(32), previousTarget: "", previousFingerprint: "" }],
    ...p,
  };
}

export function gatewaySite(p: Partial<GatewaySite> = {}): GatewaySite {
  return { name: "web", hosts: ["example.com", "www.example.com"], cert: "web", routes: [{ path: "/", upstream: "console" }], ...p };
}

function fakeSha(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return ((h >>> 0).toString(16).padStart(8, "0")).repeat(8);
}

function renderGatewayText(sites: readonly GatewaySite[]): string {
  if (sites.length === 0) return "# no sites configured\n";
  return sites
    .map((s) => `${s.hosts.join(", ")} {\n  # cert: ${s.cert || "none"}\n${s.routes.map((r) => `  handle ${r.path} { reverse_proxy ${r.upstream} }`).join("\n")}\n}`)
    .join("\n\n") + "\n";
}

function makePlan(expectedRev: number, expectedSha: string, beforeText: string, afterText: string): ConfigDiffPlan {
  const proposedSha = fakeSha(afterText);
  const changed = beforeText !== afterText;
  const beforeLines = beforeText ? beforeText.split("\n") : [];
  const afterLines = afterText ? afterText.split("\n") : [];
  const lines = changed
    ? [
        ...beforeLines.map((text) => ({ kind: "del", text })),
        ...afterLines.map((text) => ({ kind: "add", text })),
      ]
    : [];
  return {
    domain: "gateway",
    target: "gateway",
    expected_revision: expectedRev,
    expected_sha256: expectedSha,
    proposed_sha256: proposedSha,
    changed,
    added: changed ? afterLines.length : 0,
    removed: changed ? beforeLines.length : 0,
    unified_diff: changed ? `--- v${expectedRev}\n+++ proposed\n` + lines.map((l) => (l.kind === "add" ? "+" : "-") + l.text).join("\n") : "",
    hunks: changed ? [{ old_start: 1, old_count: beforeLines.length, new_start: 1, new_count: afterLines.length, lines }] : [],
    risk_level: changed ? "high" : "low",
    issues: [],
    stateless: true,
  };
}

/** 网关替身：内存里的站点与不可变版本历史，写操作记在 calls 里；status 为 null 表示没有配置网关 */
export function createTestGatewaySource(init: {
  status?: GatewayStatus | null;
  sites?: GatewaySite[];
  versions?: ConfigVersionResult[];
  previewOverride?: (params?: GatewayPreviewParams) => ConfigDiffPlan;
} = {}): GatewaySource & { sitesNow: GatewaySite[]; versions: ConfigVersionResult[]; calls: string[] } {
  const status = init.status === undefined ? gatewayStatus() : init.status;
  const initialVersions: ConfigVersionResult[] = init.versions
    ? [...init.versions]
    : [];
  const self = {
    sitesNow: [...(init.sites ?? [])],
    versions: initialVersions,
    calls: [] as string[],
    status: async () => status,
    sites: async () => self.sitesNow,
    setSite: async (site: GatewaySite) => {
      self.calls.push("set " + site.name);
      self.sitesNow = [site, ...self.sitesNow.filter((s) => s.name !== site.name)];
    },
    deleteSite: async (name: string) => {
      self.calls.push("delete " + name);
      self.sitesNow = self.sitesNow.filter((s) => s.name !== name);
    },
    async history(params?: GatewayHistoryParams): Promise<ConfigHistoryResult> {
      const sorted = [...self.versions].sort((a, b) => b.revision - a.revision);
      const before = params?.before_revision;
      const filtered = before !== undefined ? sorted.filter((v) => v.revision < before) : sorted;
      const limit = params?.limit ?? 20;
      const page = filtered.slice(0, limit).map(({ text, ...info }) => (void text, info));
      const hasMore = filtered.length > limit;
      return {
        domain: "gateway",
        target: "gateway",
        versions: page,
        total: sorted.length,
        has_more: hasMore,
        next_before: hasMore ? page[page.length - 1]?.revision : undefined,
      };
    },
    async show(revision?: number): Promise<ConfigVersionResult> {
      const sorted = [...self.versions].sort((a, b) => b.revision - a.revision);
      const found = revision !== undefined ? sorted.find((v) => v.revision === revision) : sorted[0];
      if (!found) throw new ControlError(404, "gateway revision not found", "AIR-NOT-FOUND", "req-gw-show", null);
      return found;
    },
    async preview(params?: GatewayPreviewParams): Promise<ConfigDiffPlan> {
      if (init.previewOverride) return init.previewOverride(params);
      const latest = [...self.versions].sort((a, b) => b.revision - a.revision)[0];
      const expectedRev = latest?.revision ?? 0;
      const expectedSha = latest?.sha256 ?? "";
      const beforeText = latest?.text ?? "";
      if (params?.rollback_revision !== undefined) {
        const target = self.versions.find((v) => v.revision === params.rollback_revision);
        if (!target) throw new ControlError(404, "target revision not found", "AIR-NOT-FOUND", "req-gw-preview", null);
        return makePlan(expectedRev, expectedSha, beforeText, target.text);
      }
      const afterText = renderGatewayText(params?.sites ?? self.sitesNow);
      return makePlan(expectedRev, expectedSha, beforeText, afterText);
    },
    apply: async (params?: GatewayApplyParams) => {
      self.calls.push(params?.expect_revision !== undefined ? `apply expect ${params.expect_revision}` : "apply");
      const latest = [...self.versions].sort((a, b) => b.revision - a.revision)[0];
      const currentRev = latest?.revision ?? 0;
      if (params?.expect_revision !== undefined && params.expect_revision !== currentRev) {
        throw new ControlError(409, "gateway revision conflict", "AIR-CONFLICT", "req-gw-apply", null);
      }
      const text = renderGatewayText(self.sitesNow);
      const rev = currentRev + 1;
      self.versions = [
        ...self.versions,
        {
          domain: "gateway",
          target: "gateway",
          revision: rev,
          sha256: fakeSha(text),
          size: text.length,
          source: "apply",
          author: "admin",
          note: params?.note ?? "",
          created_at: 1_766_000_000 + rev * 600,
          text,
        },
      ];
    },
    rollback: async (params: GatewayRollbackParams) => {
      self.calls.push(`rollback ${params.target_revision} expect ${params.expect_revision}`);
      const latest = [...self.versions].sort((a, b) => b.revision - a.revision)[0];
      const currentRev = latest?.revision ?? 0;
      if (params.expect_revision !== currentRev) {
        throw new ControlError(409, "gateway revision conflict", "AIR-CONFLICT", "req-gw-rollback", null);
      }
      const target = self.versions.find((v) => v.revision === params.target_revision);
      if (!target) throw new ControlError(404, "target revision not found", "AIR-NOT-FOUND", "req-gw-rollback", null);
      const rev = currentRev + 1;
      self.versions = [
        ...self.versions,
        {
          domain: "gateway",
          target: "gateway",
          revision: rev,
          sha256: target.sha256,
          size: target.size,
          source: "rollback",
          author: "admin",
          note: params.note ?? "",
          created_at: 1_766_000_000 + rev * 600,
          text: target.text,
        },
      ];
    },
  };
  return self;
}
