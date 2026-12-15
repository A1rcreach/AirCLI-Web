import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { chainLength, expiryTier, filterCerts, parseCertSearch, parseDomains } from "./model";
import { createTestCertSource, siteCert } from "./testing";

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

describe("证书页", () => {
  it("统计、时间线与表格；按地址过滤", async () => {
    await renderRoute("/certificates?expiring=7", { certSource: createTestCertSource(sample()) });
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
    await renderRoute("/certificates", { certSource, accessSource });
    await userEvent.click(await within(await screen.findByRole("table", { name: "站点证书" })).findByText("api"));
    expect(await screen.findByText("2 张（叶子在前）")).toBeTruthy();
    expect(screen.getByText("Corp CA", { selector: "dd *, dd" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "删除证书" }));
    await waitFor(() => expect(certSource.certs.map((c) => c.name)).toEqual(["web", "old"]));
    await waitFor(() => expect(screen.queryByText("2 张（叶子在前）")).toBeNull());
  });

  it("申请证书：名字规则、域名解析，签发后进详情", async () => {
    const certSource = createTestCertSource([]);
    const accessSource = createTestFactSource({ ops: { "cert.list": verdict(true), "cert.show": verdict(true), "cert.acme": verdict(true, "write", "none") } });
    await renderRoute("/certificates", { certSource, accessSource });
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
