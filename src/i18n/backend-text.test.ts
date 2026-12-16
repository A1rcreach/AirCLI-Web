import { describe, expect, it } from "vitest";
import { renderBackendText } from "./backend-text";
import { createFormatter } from "./format";

describe("后端文字的参数按类型显示", () => {
  it("time 参数（UTC RFC3339）经时间格式化入口按用户偏好显示", () => {
    const text = { key: "notify.cert.expiring.title", args: { name: "api", not_after: "2026-12-24T08:00:00Z" } };
    expect(renderBackendText("zh-CN", text, createFormatter("zh-CN", { zone: "UTC", style: "iso", relative: false }))).toBe("证书 api 将于2026-12-24T08:00Z过期");
    expect(renderBackendText("en", text, createFormatter("en", { zone: "UTC", style: "iso", relative: false }))).toBe("Certificate api expires 2026-12-24T08:00Z");
  });

  it("duration 参数（整数秒）按语言显示成时长", () => {
    const text = { key: "notify.gateway.process_failed.body", args: { error: "exit status 1", retry: "90" } };
    expect(renderBackendText("zh-CN", text)).toBe("exit status 1。1 分钟 30 秒后再次尝试。");
    expect(renderBackendText("en", text)).toBe("exit status 1. The next attempt is in 1m 30s.");
  });

  it("值不合类型时原样显示，缺的参数保留占位符", () => {
    expect(renderBackendText("en", { key: "notify.cert.expiring.title", args: { name: "api", not_after: "soon" } })).toBe("Certificate api expires soon");
    expect(renderBackendText("zh-CN", { key: "notify.cert.expiring.title", args: { name: "api" } })).toBe("证书 api 将于{not_after:time}过期");
    expect(renderBackendText("en", { key: "notify.cert.expiring.title", args: { name: "api" } })).toBe("Certificate api expires {not_after:time}");
  });
});
