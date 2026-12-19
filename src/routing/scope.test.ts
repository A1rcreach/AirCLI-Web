import { describe, expect, it } from "vitest";
import { buildHostPath, parseAppScope, switchHostPath } from "./scope";

describe("routing/scope 作用域派生与保留页切主机", () => {
  it("从 URL 精确派生 global / host / governance 三种作用域", () => {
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
    expect(parseAppScope("/hosts/tokyo-1/sites/certificates")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "sites",
      subpath: "/sites/certificates",
    });
    expect(parseAppScope("/hosts/tokyo-1/runtimes/docker")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "runtimes",
      subpath: "/runtimes/docker",
    });
    expect(parseAppScope("/hosts/tokyo-1/system/sync")).toEqual({
      kind: "host",
      hostId: "tokyo-1",
      section: "system",
      subpath: "/system/sync",
    });

    expect(parseAppScope("/governance/identity/accounts")).toEqual({
      kind: "governance",
      section: "identity",
    });
    expect(parseAppScope("/governance/settings/appearance")).toEqual({
      kind: "governance",
      section: "settings",
    });
  });

  it("切主机时保留当前同级功能页，详情子页安全回落到目标主机对应列表页", () => {
    expect(switchHostPath("/hosts/a", "b")).toBe("/hosts/b");
    expect(switchHostPath("/hosts/a/services", "b")).toBe("/hosts/b/services");
    expect(switchHostPath("/hosts/a/services/nginx/logs", "b")).toBe("/hosts/b/services");
    expect(switchHostPath("/hosts/a/services/discovery", "b")).toBe("/hosts/b/services/discovery");
    expect(switchHostPath("/hosts/a/sites", "b")).toBe("/hosts/b/sites");
    expect(switchHostPath("/hosts/a/sites/certificates/example.com", "b")).toBe("/hosts/b/sites/certificates");
    expect(switchHostPath("/hosts/a/runtimes/docker", "b")).toBe("/hosts/b/runtimes");
    expect(switchHostPath("/hosts/a/system/sync/job-1", "b")).toBe("/hosts/b/system/sync");
    expect(switchHostPath("/hosts/a/system/restore", "b")).toBe("/hosts/b/system/restore");
    expect(switchHostPath("/overview", "tokyo-1")).toBe("/hosts/tokyo-1");
    expect(buildHostPath("node/1", "/services")).toBe("/hosts/node%2F1/services");
  });
});
