import { describe, expect, it } from "vitest";
import { buildHostPath, parseAppScope, switchHostPath } from "./scope";

describe("routing/scope 作用域派生与保留页切主机", () => {
  it("从 URL 精确派生 global / host / governance / account 四种作用域", () => {
    expect(parseAppScope("/overview")).toEqual({ kind: "global" });
    expect(parseAppScope("/dashboard")).toEqual({ kind: "global" });
    expect(parseAppScope("/notifications")).toEqual({ kind: "global" });

    expect(parseAppScope("/hosts/tokyo-1")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "overview",
      subpath: "",
    });
    expect(parseAppScope("/hosts/tokyo-1/services/nginx/logs")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "services",
      subpath: "/services/nginx/logs",
    });
    expect(parseAppScope("/hosts/tokyo-1/discovery")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "discovery",
      subpath: "/discovery",
    });
    expect(parseAppScope("/hosts/tokyo-1/alerts")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "alerts",
      subpath: "/alerts",
    });
    expect(parseAppScope("/hosts/tokyo-1/sites")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "sites",
      subpath: "/sites",
    });
    expect(parseAppScope("/hosts/tokyo-1/certificates/example.com")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "certificates",
      subpath: "/certificates/example.com",
    });
    expect(parseAppScope("/hosts/tokyo-1/runtimes/systemd")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "systemd",
      subpath: "/runtimes/systemd",
    });
    expect(parseAppScope("/hosts/tokyo-1/runtimes/docker")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "docker",
      subpath: "/runtimes/docker",
    });
    expect(parseAppScope("/hosts/tokyo-1/system")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "system",
      subpath: "/system",
    });
    expect(parseAppScope("/hosts/tokyo-1/sync")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "sync",
      subpath: "/sync",
    });
    expect(parseAppScope("/hosts/tokyo-1/restore/rst-1")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "restore",
      subpath: "/restore/rst-1",
    });

    expect(parseAppScope("/governance/enroll")).toEqual({
      kind: "governance",
      section: "enroll",
    });
    expect(parseAppScope("/governance/enroll/setup")).toEqual({
      kind: "governance",
      section: "enrollSetup",
    });
    expect(parseAppScope("/governance/enroll/tokens")).toEqual({
      kind: "governance",
      section: "enrollTokens",
    });
    expect(parseAppScope("/governance/identity/accounts")).toEqual({
      kind: "governance",
      section: "identityAccounts",
    });
    expect(parseAppScope("/governance/identity/tokens")).toEqual({
      kind: "governance",
      section: "identityTokens",
    });
    expect(parseAppScope("/governance/identity/credentials")).toEqual({
      kind: "governance",
      section: "identityCredentials",
    });
    expect(parseAppScope("/governance/sso/users")).toEqual({
      kind: "governance",
      section: "ssoUsers",
    });
    expect(parseAppScope("/governance/sso/oidc")).toEqual({
      kind: "governance",
      section: "ssoOidc",
    });
    expect(parseAppScope("/governance/sso/tickets")).toEqual({
      kind: "governance",
      section: "ssoTickets",
    });
    expect(parseAppScope("/governance/settings/security")).toEqual({
      kind: "governance",
      section: "settings",
      category: "security",
    });
    expect(parseAppScope("/governance/identity/roles")).toEqual({
      kind: "governance",
      section: "identityRoles",
    });
    expect(parseAppScope("/account/settings")).toEqual({
      kind: "account",
      section: "settings",
    });
    expect(parseAppScope("/account/settings/appearance")).toEqual({
      kind: "account",
      section: "settings",
      category: "appearance",
    });
    expect(parseAppScope("/account/sessions")).toEqual({
      kind: "account",
      section: "sessions",
    });
    expect(parseAppScope("/account/performance")).toEqual({
      kind: "account",
      section: "performance",
    });
  });

  it("切主机时保留当前同级功能页，详情子页安全回落到目标主机对应列表页", () => {
    expect(switchHostPath("/hosts/a", "b")).toBe("/hosts/b");
    expect(switchHostPath("/hosts/a/services", "b")).toBe("/hosts/b/services");
    expect(switchHostPath("/hosts/a/services/nginx/logs", "b")).toBe("/hosts/b/services");
    expect(switchHostPath("/hosts/a/discovery", "b")).toBe("/hosts/b/discovery");
    expect(switchHostPath("/hosts/a/alerts", "b")).toBe("/hosts/b/alerts");
    expect(switchHostPath("/hosts/a/sites", "b")).toBe("/hosts/b/sites");
    expect(switchHostPath("/hosts/a/certificates/example.com", "b")).toBe("/hosts/b/certificates");
    expect(switchHostPath("/hosts/a/runtimes/systemd", "b")).toBe("/hosts/b/runtimes/systemd");
    expect(switchHostPath("/hosts/a/runtimes/docker", "b")).toBe("/hosts/b/runtimes/docker");
    expect(switchHostPath("/hosts/a/system", "b")).toBe("/hosts/b/system");
    expect(switchHostPath("/hosts/a/sync/job-1", "b")).toBe("/hosts/b/sync");
    expect(switchHostPath("/hosts/a/restore", "b")).toBe("/hosts/b/restore");
    expect(switchHostPath("/overview", "tokyo-1")).toBe("/hosts/tokyo-1");
    expect(buildHostPath("node/1", "/services")).toBe("/hosts/node%2F1/services");
  });
});
