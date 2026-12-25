import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { SERVICE_TEST_ADMIN as ADMIN, SERVICE_TEST_READS as READS } from "../../testing/service-fixtures";
import { createTestFactSource, verdict } from "../../access/testing";
import { ControlError } from "../../control";
import { renderBackendText } from "../../i18n/backend-text";
import {
  createTestServicesSource,
  sampleServiceFleet as fleet,
  serviceRoot,
} from "./testing";

describe("新建服务", () => {
  it("表单：看不到根列表时服务目录交给后端的默认根，名字即时校验，新建后进详情；服务端的拒绝贴在表单里并带请求 ID", async () => {
    const servicesSource = createTestServicesSource({ services: fleet() });
    await renderRoute("/hosts/local/services/new", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    await userEvent.click(await screen.findByRole("tab", { name: "自定义 systemd 服务" }));
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    const submit = within(dialog).getByRole("button", { name: /^新建服务/ });
    expect(submit.getAttribute("aria-disabled")).toBe("true");
    const name = within(dialog).getByRole("textbox", { name: "服务名" });
    await userEvent.type(name, "Bad_Name");
    expect(within(dialog).getAllByText(/服务名只能用小写字母/).length).toBeGreaterThan(0);
    await userEvent.clear(name);
    await userEvent.type(name, "web");
    expect((await within(dialog).findAllByText("这个名字已经有服务在用")).length).toBeGreaterThan(0);
    await userEvent.clear(name);
    await userEvent.type(name, "airctl-x");
    expect(within(dialog).getAllByText(/留给 AirCreach 自己/).length).toBeGreaterThan(0);
    await userEvent.clear(name);
    await userEvent.type(name, "api-worker");
    // 看不到根列表：默认根只读占位，不写 home，由后端放进默认根
    expect((within(dialog).getByRole("textbox", { name: "服务根" }) as HTMLInputElement).value).toBe("默认根");
    expect(within(dialog).getByText("<默认根>/api-worker")).toBeTruthy();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "启动命令" }), './run.sh --msg "hello world"');
    await userEvent.type(within(dialog).getByRole("textbox", { name: /监听端口/ }), "8080, 9090");
    await userEvent.type(within(dialog).getByRole("textbox", { name: /说明/ }), "演示服务");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建服务/ }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(['create api-worker @services ["./run.sh","--msg","hello world"] ports 8080,9090 演示服务']));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "新建服务" })).toBeNull());
    expect(servicesSource.data.find((s) => s.name === "api-worker")).toMatchObject({ installed: false, origin: "managed", home: "services", group: "" });
  });
  it("后端拒绝（带错误码和请求 ID）时行内说明，不关对话框、不弹整页错误", async () => {
    const servicesSource = createTestServicesSource({ services: [] });
    servicesSource.create = async () => {
      throw new ControlError(422, "argv[0] \"x\" is not allowed", "AIR-SAFETY-CHECK", "req-77", null);
    };
    await renderRoute("/hosts/local/services/new", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN } }) });
    await userEvent.click(await screen.findByRole("tab", { name: "自定义 systemd 服务" }));
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: "服务名" }), "api");
    await userEvent.type(within(dialog).getByRole("textbox", { name: "启动命令" }), "x");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建服务/ }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    const alert = await within(dialog).findByRole("alert");
    expect(alert.textContent).toContain("没有通过安全检查");
    expect(alert.textContent).toContain('argv[0] "x" is not allowed');
    expect(alert.textContent).toContain("AIR-SAFETY-CHECK");
    expect(alert.textContent).toContain("请求 ID req-77");
    expect(screen.queryByText(/这个页面在渲染或加载时出错/)).toBeNull();
  });
  it("没有 service.create 权限：对话框写原因，列表页的“新建”不可点", async () => {
    await renderRoute("/hosts/local/services/new", { servicesSource: createTestServicesSource({ services: fleet() }), accessSource: createTestFactSource({ ops: { ...READS, "service.create": verdict(false, "write", "standard", "no-rule") } }) });
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    expect(await within(dialog).findByText(renderBackendText("zh-CN", { key: "reason.no-rule" }), { exact: false })).toBeTruthy();
  });

  it("新建：管理员看得到根列表时默认选中后端标记的默认根（不认固定根名），新建时带上它", async () => {
    const servicesSource = createTestServicesSource({ services: fleet(), roots: [serviceRoot({ default: false }), serviceRoot({ name: "apps", path: "/aircreach/apps", default: true, builtin: false })] });
    await renderRoute("/hosts/local/services/new", { servicesSource, accessSource: createTestFactSource({ ops: { ...READS, ...ADMIN, "service.discovery.config.get": verdict(true) } }) });
    await userEvent.click(await screen.findByRole("tab", { name: "自定义 systemd 服务" }));
    const dialog = await screen.findByRole("dialog", { name: "新建服务" });
    await userEvent.type(within(dialog).getByRole("textbox", { name: "服务名" }), "api-worker");
    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: "服务根" }).textContent).toContain("apps · 默认"));
    expect(within(dialog).getByText("/aircreach/apps/api-worker")).toBeTruthy();
    await userEvent.type(within(dialog).getByRole("textbox", { name: "启动命令" }), "./run.sh");
    await userEvent.click(within(dialog).getByRole("button", { name: /^新建服务/ }));
    await userEvent.click(screen.getByRole("button", { name: "确认" }));
    await waitFor(() => expect(servicesSource.calls).toEqual(['create api-worker @apps ["./run.sh"]']));
  });
});
