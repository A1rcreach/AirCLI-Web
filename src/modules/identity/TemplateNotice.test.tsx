import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { TemplateNotice } from "./TemplateNotice";
import type { TemplatePending, TemplateSource } from "./template";

function fakeTemplate() {
  let pending: TemplatePending | null = { role: "member", digest: "bbbbbbbbbbbbbbbb", version: 2, currentVersion: 2, added: ["notify.list"], dropped: ["service.restart"] };
  const dismissed: string[] = [];
  const source: TemplateSource = { show: async () => pending, dismiss: async (d) => void (dismissed.push(d), (pending = null)) };
  return { source, dismissed };
}

describe("Q9 预置角色升级提示", () => {
  it("通知中心与角色页共用一份状态：一处忽略，两处都消失；只提示不自动应用", async () => {
    const { source, dismissed } = fakeTemplate();
    const accessSource = createTestFactSource({ ops: { "access.template.show": verdict(true), "access.template.dismiss": verdict(true, "write", "standard") } });
    await renderWithProviders(
      <>
        <TemplateNotice placement="inbox" />
        <TemplateNotice placement="roles" />
      </>,
      { accessSource, templateSource: source },
    );
    await waitFor(() => expect(screen.getAllByRole("region", { name: "预置角色有新的预置模板" })).toHaveLength(2));
    expect(screen.getByRole("link", { name: "去角色页查看" })).toBeInTheDocument();
    expect(screen.getAllByText(/重置会加入：.*notify\.list/)).toHaveLength(2);
    expect(screen.getAllByText(/重置会去掉：.*service\.restart/)).toHaveLength(2);
    await userEvent.click(screen.getAllByRole("button", { name: "忽略此版本" })[0] as HTMLElement);
    await userEvent.click(await screen.findByRole("button", { name: "确认" }));
    await waitFor(() => expect(screen.queryAllByRole("region", { name: "预置角色有新的预置模板" })).toHaveLength(0));
    expect(dismissed).toEqual(["bbbbbbbbbbbbbbbb"]);
  });

  it("没有 access.template.show 权限时不拉取、不显示", async () => {
    const { source } = fakeTemplate();
    await renderWithProviders(<TemplateNotice placement="roles" />, { accessSource: createTestFactSource({ ops: {} }), templateSource: source });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("region", { name: "预置角色有新的预置模板" })).toBeNull();
  });
});
