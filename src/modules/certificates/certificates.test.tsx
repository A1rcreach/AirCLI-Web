import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestSettingSource } from "../../settings/testing";
import { createTestFactSource, verdict } from "../../access/testing";
import { certKindLabel, chainLength, currentChannelCert, expiryTier, filterCerts, channelCertState, parseDomains, pemBlocks, pemFingerprint, revokeReasonIssue } from "./model";
import { parseCertSearch } from "./search";
import type { SiteCert } from "./source";
import { createTestCertSource, channelCert, siteCert } from "./testing";
import { createControlCertSource } from "./source";
import { ControlError, type ControlTransport } from "../../control";

const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);

function sample(t = now()) {
  return [
    siteCert({ name: "web", domains: ["a.example.com", "b.example.com"], notAfter: t + 60 * DAY }),
    siteCert({ name: "api", source: "import", issuer: "Corp CA", domains: ["api.example.com"], notAfter: t + 5 * DAY }),
    siteCert({ name: "old", domains: ["old.example.com"], notAfter: t - DAY }),
  ];
}

describe("证书模型", () => {
  it("密钥算法的显示名", () => {
    expect(["ecdsa-p256", "ecdsa-p384", "ecdsa-p521", "rsa-2048", "ed25519", "unknown", "dsa-1024"].map((k) => certKindLabel(k, "未知"))).toEqual(["ECDSA P-256", "ECDSA P-384", "ECDSA P-521", "RSA 2048", "Ed25519", "未知", "dsa-1024"]);
  });
  it("到期分档", () => {
    const t = 1_000_000;
    expect([-1, 3, 10, 20, 40].map((d) => expiryTier(t + d * DAY, t))).toEqual(["expired", "d7", "d14", "d30", "ok"]);
  });
  it("过滤与排序：按到期时间升序", () => {
    const t = now();
    const all = sample(t);
    expect(filterCerts(all, {}, t).map((c) => c.name)).toEqual(["old", "api", "web"]);
    expect(filterCerts(all, { kind: "import" }, t).map((c) => c.name)).toEqual(["api"]);
    expect(filterCerts(all, { expiring: 7 }, t).map((c) => c.name)).toEqual(["old", "api"]);
    expect(filterCerts(all, { q: "B.EXAMPLE" }, t).map((c) => c.name)).toEqual(["web"]);
  });
  it("搜索参数、域名解析、链长度", () => {
    expect(parseCertSearch({ kind: "acme", expiring: "14", q: " x " })).toEqual({ kind: "acme", expiring: 14, q: "x" });
    expect(parseCertSearch({ kind: "x", expiring: "9" })).toEqual({});
    expect(parseDomains("a.com, b.com  a.com\nC.com")).toEqual(["a.com", "b.com", "c.com"]);
    expect(chainLength("-----BEGIN CERTIFICATE-----\n-----BEGIN CERTIFICATE-----")).toBe(2);
    expect(chainLength(undefined)).toBe(0);
  });
});

describe("内部通道证书模型", () => {
  it("当前证书、状态、PEM 拆分与指纹、吊销理由", async () => {
    const t = 1_000_000;
    const certs = [channelCert({ generation: 1, serial: "01", notAfter: t + 100, revokedAt: t - 10 }), channelCert({ generation: 2, serial: "02", notAfter: t + 100 }), channelCert({ generation: 3, serial: "03", notAfter: t - 1 })];
    // 最新一张没吊销的就是当前（过期与否由状态另外表达）
    expect(currentChannelCert(certs)?.serial).toBe("03");
    expect(certs.map((c) => channelCertState(c, certs[1], t))).toEqual(["revoked", "current", "expired"]);
    expect(channelCertState(channelCert({ serial: "09", notAfter: t + 5 }), certs[1], t)).toBe("superseded");
    const pem = channelCert({}).certificate;
    expect(pemBlocks(pem)).toHaveLength(2);
    // "QkJC" 是 "BBB" 的 base64
    expect(await pemFingerprint(pemBlocks(pem)[1] ?? "")).toBe(await sha("BBB"));
    expect(await pemFingerprint("-----BEGIN CERTIFICATE-----\n!!\n-----END CERTIFICATE-----")).toBeNull();
    expect(["", "  ", "丢失", "x".repeat(201), "a\u0007b"].map(revokeReasonIssue)).toEqual(["empty", "empty", null, "long", "control"]);
    expect(parseCertSearch({ view: "channel" })).toEqual({ view: "channel" });
    expect(parseCertSearch({ view: "x" })).toEqual({});
  });
});

async function sha(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const CHANNEL_ADMIN = { "cert.list": verdict(true), "cert.channel.list": verdict(true), "cert.channel.revoke": verdict(true, "write", "none") };

describe("内部通道证书分区", () => {
  it("内部通道 CA、证书列表；吊销要写理由，吊销后换发新一代", async () => {
    const t = now();
    const certSource = createTestCertSource([], [channelCert({ generation: 1, serial: "0a", notAfter: t + 10 * 86400, revokedAt: t - 86400 }), channelCert({ generation: 2, serial: "0b", notAfter: t + 300 * 86400 })]);
    await renderRoute("/hosts/local/sites/certificates?view=channel", { certSource, accessSource: createTestFactSource({ ops: CHANNEL_ADMIN }) });
    const ca = await screen.findByRole("region", { name: "内部通道 CA（主机代理）" });
    const fp = (await sha("BBB")).replace(/(..)(?=.)/g, "$1:");
    expect(await within(ca).findByText(fp)).toBeTruthy();
    expect(within(ca).getByText("内部通道 ctl 第 2 代")).toBeTruthy();
    const table = screen.getByRole("table", { name: "内部通道证书" });
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(within(table).getByText("当前")).toBeTruthy();
    expect(within(table).getByText("已吊销")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "吊销并换发" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /^吊销并换发/ }).getAttribute("aria-disabled")).toBe("true");
    await userEvent.type(within(dialog).getByLabelText("吊销理由"), "怀疑私钥泄露");
    await userEvent.click(within(dialog).getByRole("button", { name: "吊销并换发" }));
    await waitFor(() => expect(certSource.revocations).toEqual(["0b 怀疑私钥泄露"]));
    await waitFor(() => expect(within(screen.getByRole("table", { name: "内部通道证书" })).getAllByRole("row")).toHaveLength(4));
    expect(within(screen.getByRole("table", { name: "内部通道证书" })).getByText("#3")).toBeTruthy();
    expect(within(screen.getByRole("table", { name: "内部通道证书" })).getAllByText("已吊销")).toHaveLength(2);
  });

  it("不是管理员：分区写明原因，不去读", async () => {
    const certSource = createTestCertSource([], [channelCert({})]);
    await renderRoute("/hosts/local/sites/certificates?view=channel", { certSource, accessSource: createTestFactSource({ ops: { "cert.list": verdict(true), "cert.channel.list": verdict(false, "read", "none", "admin-required") } }) });
    expect(await screen.findByText(/内部通道证书只有管理员能看/)).toBeTruthy();
    expect(screen.queryByRole("table", { name: "内部通道证书" })).toBeNull();
  });
});

describe("证书页", () => {
  it("统计、时间线与表格；按地址过滤", async () => {
    await renderRoute("/hosts/local/sites/certificates?expiring=7", { certSource: createTestCertSource(sample()) });
    const table = await screen.findByRole("table", { name: "站点证书" });
    await waitFor(() => expect(within(table).getAllByRole("row")).toHaveLength(3));
    expect(within(table).queryByText("web")).toBeNull();
    expect(within(table).getByText("剩 5 天")).toBeTruthy();
    const timeline = screen.getByRole("region", { name: "到期时间线" });
    expect(within(timeline).getAllByRole("link")).toHaveLength(3);
  });

  it("点一行进详情面板，删除后回到列表", async () => {
    const certSource = createTestCertSource(sample());
    const accessSource = createTestFactSource({ ops: { "cert.list": verdict(true), "cert.show": verdict(true), "cert.delete": verdict(true, "write", "none") } });
    await renderRoute("/hosts/local/sites/certificates", { certSource, accessSource });
    await userEvent.click(await within(await screen.findByRole("table", { name: "站点证书" })).findByText("api"));
    expect(await screen.findByText("2 张（叶子在前）")).toBeTruthy();
    expect(screen.getByText("Corp CA", { selector: "dd *, dd" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "查看这张证书的审计" }).getAttribute("href")).toBe("/governance/audit?target=cert%3Aapi");
    await userEvent.click(screen.getByRole("button", { name: "删除证书" }));
    await waitFor(() => expect(certSource.certs.map((c) => c.name)).toEqual(["web", "old"]));
    await waitFor(() => expect(screen.queryByText("2 张（叶子在前）")).toBeNull());
  });

  it("申请证书：名字规则、域名解析，签发后进详情", async () => {
    const certSource = createTestCertSource([]);
    const accessSource = createTestFactSource({ ops: { "cert.list": verdict(true), "cert.show": verdict(true), "cert.acme": verdict(true, "write", "none") } });
    await renderRoute("/hosts/local/sites/certificates", { certSource, accessSource });
    expect(await screen.findByText("还没有站点证书。可以向 ACME 申请一张。")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "申请证书" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.type(within(dialog).getByLabelText("名字"), "-bad");
    expect(within(dialog).getByText(/名字只能用小写字母/)).toBeTruthy();
    await userEvent.clear(within(dialog).getByLabelText("名字"));
    await userEvent.type(within(dialog).getByLabelText("名字"), "shop");
    await userEvent.type(within(dialog).getByLabelText("域名"), "shop.example.com, www.shop.example.com");
    await userEvent.click(within(dialog).getByRole("button", { name: "申请" }));
    await waitFor(() => expect(certSource.certs.map((c) => c.domains)).toEqual([["shop.example.com", "www.shop.example.com"]]));
    expect(await screen.findByText("2 张（叶子在前）")).toBeTruthy();
  });
});

describe("证书表的列", () => {
  it("按 cert.columns 的选择和顺序显示，密钥算法列显示叶子证书的算法，到期时间列带到期状态", async () => {
    const certs = sample();
    certs[0] = { ...(certs[0] as SiteCert), kind: "rsa-4096" };
    await renderRoute("/hosts/local/sites/certificates", { certSource: createTestCertSource(certs), settingSource: createTestSettingSource({ values: { "cert.columns": ["not_after", "kind", "name"] } }) });
    const table = await screen.findByRole("table", { name: "站点证书" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["到期时间", "密钥算法", "名字"]);
    expect(within(table).getByText("RSA 4096")).toBeTruthy();
    expect(within(table).getAllByText("ECDSA P-256").length).toBeGreaterThan(0);
    expect(within(table).getByText("剩 5 天")).toBeTruthy();
  });
});
describe("内部通道证书：链路 CA 未配置（AIR-UNSUPPORTED 501）", () => {
  it("真实数据源将 cert.channel.list 的 AIR-UNSUPPORTED 翻译为 configured=false，其余错误继续抛出", async () => {
    const mkTransport = (err: ControlError): ControlTransport => ({
      fingerprint: "fp",
      login: async () => ({ account: "admin", expiresAt: 0 }),
      logout: async () => undefined,
      contract: async () => "fp",
      onResponse: () => () => undefined,
      call: async () => {
        throw err;
      },
    });
    const unsupported = createControlCertSource(
      mkTransport(new ControlError(501, "no link CA", "AIR-UNSUPPORTED", "r-1", null)),
    );
    expect(await unsupported.listChannelCerts()).toEqual({ configured: false });

    const internal = createControlCertSource(
      mkTransport(new ControlError(500, "boom", "AIR-INTERNAL", "r-2", null)),
    );
    await expect(internal.listChannelCerts()).rejects.toThrow("boom");
  });

  it("证书页 ?view=channel 在未配置链路 CA 时渲染未配置空态，不展示错误卡", async () => {
    const certSource = createTestCertSource([], [], { linkCaConfigured: false });
    const accessSource = createTestFactSource({ ops: CHANNEL_ADMIN });
    await renderRoute("/hosts/local/sites/certificates?view=channel", { certSource, accessSource });
    expect(await screen.findByText("未配置内部链路 CA")).toBeTruthy();
    expect(screen.queryByText(/渲染或加载时出错/)).toBeNull();
  });
});
