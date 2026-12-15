import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestCertSource, siteCert } from "../certificates/testing";
import { createTestMonitorSource, finding } from "../monitoring/testing";
import { createTestAuditSource, decision } from "../audit/testing";
import { createTestOverviewSource } from "./testing";

const now = () => Math.floor(Date.now() / 1000);

describe("总览", () => {
  it("每张卡读自己的数据源；没有权限的卡写原因；未接入的写明在等哪个批次", async () => {
    await renderRoute("/overview", {
      accessSource: createTestFactSource({ ops: { "system.health": verdict(true), "cert.list": verdict(true), "monitor.findings": verdict(false, "read", "none", "class-admin-only"), "audit.authz.list": verdict(true) } }),
      overviewSource: createTestOverviewSource({ operations: 42, failed: 2, unfinished: 1, auditRecords: 42, auditChain: "broken at seq 9" }),
      certSource: createTestCertSource([siteCert({ name: "api", notAfter: now() + 3 * 86400 }), siteCert({ name: "web", notAfter: now() + 90 * 86400 })]),
      monitorSource: createTestMonitorSource({ findings: [finding({})] }),
      auditSource: createTestAuditSource({ authz: [decision({ requestId: "r1", op: "service.restart", user: "zhu" })] }),
    });
    const health = await screen.findByRole("region", { name: "守护进程" });
    expect(await within(health).findByText("执行审计哈希链异常：broken at seq 9")).toBeTruthy();
    const certs = screen.getByRole("region", { name: "证书" });
    expect(await within(certs).findByText(/最近到期：api/)).toBeTruthy();
    const monitor = screen.getByRole("region", { name: "监控" });
    expect(within(monitor).queryByText("未解决的警告")).toBeNull();
    expect(monitor.textContent).toMatch(/只有管理员/);
    const audit = screen.getByRole("region", { name: "最近的请求" });
    expect(await within(audit).findByText("service.restart")).toBeTruthy();
    expect(screen.getByText("等后端 S1")).toBeTruthy();
    expect(screen.getByText("等后端 G-2")).toBeTruthy();
  });
});
