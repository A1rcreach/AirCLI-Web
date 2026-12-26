import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestSettingSource } from "../../settings/testing";
import { createTestRuntimesSource, runtimeStatus } from "../runtimes/testing";
import { lineDiff, memberHue, splitMember } from "./model";
import { composeService, composeSha, createTestServicesSource } from "./testing";
import type { ConfigVersionResult } from "../../contract/contract";

const READS = Object.fromEntries(
  [
    "service.list",
    "service.show",
    "service.logs",
    "service.stats",
    "service.compose.history",
    "service.compose.show",
    "service.compose.preview",
    "service.ext.docker.compose.files",
  ].map((op) => [op, verdict(true)]),
);
const WRITES = {
  "service.compose.import": verdict(true, "write", "standard"),
  "service.compose.set": verdict(true, "write", "critical"),
};
const PATH = "/srv/shop/compose.yaml";
const V1 = "services:\n  web:\n    image: nginx:1.27\n";
const version = (v: number, text: string, p: Partial<ConfigVersionResult> = {}): ConfigVersionResult => ({
  domain: "compose",
  target: "shop",
  revision: v,
  path: PATH,
  sha256: composeSha(text),
  size: text.length,
  source: "import",
  author: "airctl",
  note: "",
  created_at: 1_766_000_000 + v * 600,
  text,
  ...p,
});
const typed = () => createTestSettingSource({ values: { "ui.confirm_method": "type" } });

describe("compose 模型", () => {
  it("逐行对比：公共头尾不动，中间按最长公共子序列给出增删", () => {
    expect(lineDiff("a\nb\nc", "a\nx\nc")).toEqual([
      { kind: "same", text: "a" },
      { kind: "add", text: "x" },
      { kind: "del", text: "b" },
      { kind: "same", text: "c" },
    ]);
    expect(lineDiff("a\nb", "a\nb")).toEqual([
      { kind: "same", text: "a" },
      { kind: "same", text: "b" },
    ]);
    expect(lineDiff("", "x").filter((l) => l.kind !== "same")).toEqual([
      { kind: "add", text: "x" },
      { kind: "del", text: "" },
    ]);
  });
  it("合并日志的成员前缀与颜色：同一成员同一色相，没有前缀的行原样", () => {
    expect(splitMember("shop-db-1 | ready")).toEqual({ member: "shop-db-1", rest: "ready" });
    expect(splitMember("plain line")).toBeNull();
    const members = ["shop-db-1", "shop-web-1"];
    expect(memberHue("shop-db-1", members)).toBe(memberHue("shop-db-1", members));
    expect(memberHue("shop-db-1", members)).not.toBe(memberHue("shop-web-1", members));
  });
});

describe("compose 文件", () => {
  it("编辑期间别人存了新版本：经预演抽屉提交带 expect_revision 被拒，提示并发冲突，一键重新预演后基于新版本提交", async () => {
    const servicesSource = createTestServicesSource({
      services: [composeService()],
      composeVersions: [version(1, V1)],
      machineFiles: { [PATH]: V1 },
    });
    await renderRoute("/hosts/local/services/shop/x/compose.files", {
      servicesSource,
      accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }),
      settingSource: typed(),
    });
    const viewer = await screen.findByRole("region", { name: "文件内容" });
    await userEvent.click(await within(viewer).findByRole("button", { name: /编辑/ }));
    const editor = await screen.findByRole("region", { name: "编辑 compose 文件" });
    const box = within(editor).getByRole("textbox", { name: "编辑 compose 文件" });
    await userEvent.type(box, "  db:{Enter}    image: postgres:16{Enter}");

    // 打开预演抽屉（此时预演基准为 v1）
    await userEvent.click(within(editor).getByRole("button", { name: /预演变更并保存/ }));
    const drawer = await screen.findByRole("dialog");
    await within(drawer).findByText(/基准版本 v1/);

    // 模拟并发写入推进到 v2
    await servicesSource.composeSet({
      name: "shop",
      path: PATH,
      text: V1 + "# 别人加的\n",
      expect_revision: 1,
    });

    // 确认提交 -> 触发 AIR-CONFLICT
    await userEvent.click(within(drawer).getByRole("button", { name: /确认并应用变更/ }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "shop{Enter}");
    await waitFor(() => expect(within(drawer).getAllByText("检测到并发版本冲突").length).toBeGreaterThan(0));

    // 点击一键重新预演并刷新 -> 基准更新为 v2
    await userEvent.click(within(drawer).getByRole("button", { name: /重新预演并刷新/ }));
    await within(drawer).findByText(/基准版本 v2/);

    // 再次确认提交 -> 基于 v2 写入 v3
    await userEvent.click(within(drawer).getByRole("button", { name: /确认并应用变更/ }));
    await userEvent.type(await screen.findByLabelText(/输入下面的名字以确认/), "shop{Enter}");
    await waitFor(() =>
      expect(servicesSource.calls.filter((c) => c.startsWith("compose.set"))).toEqual([
        "compose.set shop " + PATH + " expect 1",
        "compose.set shop " + PATH + " expect 1",
        "compose.set shop " + PATH + " expect 2",
      ]),
    );
    expect(servicesSource.versions.map((v) => v.revision)).toEqual([1, 2, 3]);
  });

  it("登记的项目只读：编辑置灰写原因并给出接管入口", async () => {
    const servicesSource = createTestServicesSource({
      services: [composeService({ origin: "registered" })],
      composeVersions: [version(1, V1)],
      machineFiles: { [PATH]: V1 },
    });
    await renderRoute("/hosts/local/services/shop/x/compose.files", {
      servicesSource,
      accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }),
    });
    const viewer = await screen.findByRole("region", { name: "文件内容" });
    const edit = await within(viewer).findByRole("button", { name: /编辑/ });
    expect(edit.getAttribute("aria-disabled")).toBe("true");
    expect(within(viewer).getByRole("link", { name: "接管这个项目" }).getAttribute("href")).toContain("source=compose");
  });

  it("Podman 的 compose 项目只读", async () => {
    const runtimesSource = createTestRuntimesSource({
      runtimes: { docker: runtimeStatus("ready", { flavor: "podman" }) },
    });
    await renderRoute("/hosts/local/services/shop/x/compose.files", {
      servicesSource: createTestServicesSource({
        services: [composeService()],
        composeVersions: [version(1, V1)],
        machineFiles: { [PATH]: V1 },
      }),
      runtimesSource,
      accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }),
    });
    const viewer = await screen.findByRole("region", { name: "文件内容" });
    const edit = await within(viewer).findByRole("button", { name: /编辑/ });
    await waitFor(() => expect(edit.getAttribute("aria-disabled")).toBe("true"));
    expect(document.getElementById(edit.getAttribute("aria-describedby") ?? "")?.textContent).toContain("Podman");
  });

  it("机器上的文件和最新版本不同：提示先导入，编辑置灰；导入后记下新版本", async () => {
    const servicesSource = createTestServicesSource({
      services: [composeService()],
      composeVersions: [version(1, V1)],
      machineFiles: { [PATH]: V1 + "# 手改\n" },
    });
    servicesSource.composeFiles = async () => ({
      project: "shop",
      working_dir: "/srv/shop",
      files: [{ path: PATH, text: servicesSource.machineFiles[PATH] ?? "", sha256: "ff".repeat(32) }],
      missing: [],
    });
    await renderRoute("/hosts/local/services/shop/x/compose.files", {
      servicesSource,
      accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }),
    });
    expect(await screen.findByText(/有人在机器上改过/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "从机器导入" }));
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toContain("compose.import shop"));
    expect(servicesSource.versions.map((v) => v.revision)).toEqual([1, 2]);
  });

  it("没有 compose.set 权限的人看不到编辑", async () => {
    await renderRoute("/hosts/local/services/shop/x/compose.files", {
      servicesSource: createTestServicesSource({
        services: [composeService()],
        composeVersions: [version(1, V1)],
        machineFiles: { [PATH]: V1 },
      }),
      accessSource: createTestFactSource({
        ops: { ...READS, "service.compose.set": verdict(false, "write", "critical", "no-rule") },
      }),
    });
    const viewer = await screen.findByRole("region", { name: "文件内容" });
    expect(await within(viewer).findByText(/nginx:1\.27/)).toBeTruthy();
    expect(within(viewer).queryByRole("button", { name: /编辑/ })).toBeNull();
  });
});

describe("compose 变更历史", () => {
  it("文件与变更历史分段切换：历史时间线可回滚至此版本并拉起纯预演抽屉", async () => {
    await renderRoute("/hosts/local/services/shop/x/compose.files", {
      servicesSource: createTestServicesSource({
        services: [composeService()],
        composeVersions: [version(1, V1), version(2, V1 + "# two\n")],
        machineFiles: { [PATH]: V1 + "# two\n" },
      }),
      accessSource: createTestFactSource({ ops: { ...READS, ...WRITES } }),
    });
    await userEvent.click(await screen.findByRole("radio", { name: "变更历史" }).catch(async () => screen.findByRole("button", { name: "变更历史" })));
    const history = await screen.findByRole("region", { name: "变更历史" });
    expect(await within(history).findByRole("button", { name: /回滚至此版本/ })).toBeTruthy();
    await userEvent.click(within(history).getByRole("button", { name: /回滚至此版本/ }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).queryByRole("tab", { name: "版本历史" })).toBeNull();
    expect(within(drawer).getAllByRole("button", { name: "重新预演" })).toHaveLength(1);
    expect(await within(drawer).findByText(/预演回滚至历史版本/)).toBeTruthy();
  });
});
