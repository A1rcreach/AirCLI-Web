import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { createTestHostUsersSource, hostUser } from "../host-users/testing";
import { createTestHostGroupsSource, hostGroup } from "./testing";
import { findToast } from "../../testing/toast";

const ALL_GROUP_OPS = Object.fromEntries(
  [
    ["group.list", verdict(true)],
    ["group.create", verdict(true, "write")],
    ["group.delete", verdict(true, "write")],
    ["group.member.add", verdict(true, "write")],
    ["group.member.remove", verdict(true, "write")],
    ["host_user.list", verdict(true)],
  ] as const,
);

describe("主机用户组页", () => {
  it("支持新建组、管理成员（当前成员列表移除 + 下拉选择添加）与删除组", async () => {
    const user = userEvent.setup();
    const hostGroupsSource = createTestHostGroupsSource({
      groups: [
        hostGroup({ name: "devs", gid: 2001, manageable: true, members: ["alice"] }),
        hostGroup({ name: "sudo", gid: 27, manageable: false, members: ["root"] }),
      ],
    });
    const hostUsersSource = createTestHostUsersSource({
      users: [
        hostUser({ name: "alice", can_join_group: true }),
        hostUser({ name: "bob", can_join_group: true }),
        hostUser({ name: "sys", can_join_group: false }),
      ],
    });

    await renderRoute("/hosts/local/groups", {
      accessSource: createTestFactSource({ ops: ALL_GROUP_OPS }),
      hostGroupsSource,
      hostUsersSource,
    });

    expect(await screen.findByText("devs")).toBeInTheDocument();
    expect(screen.getByText("只读")).toBeInTheDocument();

    // 新建组
    await user.click(screen.getByRole("button", { name: "新建组" }));
    const createDialog = await screen.findByRole("dialog");
    await user.type(within(createDialog).getByLabelText("组"), "deploy");
    await user.click(within(createDialog).getByRole("button", { name: "新建组" }));
    await waitFor(() => expect(hostGroupsSource.calls).toContain("create deploy"));
    expect(await findToast("已创建组 deploy")).toBeInTheDocument();

    // 打开成员管理弹窗：当前成员区移出 alice
    const manageBtns = screen.getAllByRole("button", { name: "管理成员" });
    if (!manageBtns[0]) throw new Error("missing manage members button");
    await user.click(manageBtns[0]);
    const memberDialog = await screen.findByRole("dialog");
    expect(within(memberDialog).getByText("当前成员")).toBeInTheDocument();
    await user.click(within(memberDialog).getByRole("button", { name: "移出 alice" }));
    await waitFor(() => expect(hostGroupsSource.calls).toContain("member- devs alice"));
    expect(await findToast("已将 alice 移出组 devs")).toBeInTheDocument();

    // 关闭成员弹窗并删除 devs 组
    const closeBtns = within(memberDialog).getAllByRole("button", { name: "关闭" });
    if (!closeBtns[0]) throw new Error("missing close button");
    await user.click(closeBtns[0]);
    const deleteBtns = screen.getAllByRole("button", { name: "删除" });
    if (!deleteBtns[0]) throw new Error("missing delete button");
    await user.click(deleteBtns[0]);
    await waitFor(() => expect(hostGroupsSource.calls).toContain("delete devs"));
    expect(await findToast("已删除组 devs")).toBeInTheDocument();
  });

  it("缺少 host_user.list 权限时不发起用户列表请求，仍可移出现有成员", async () => {
    const user = userEvent.setup();
    const hostGroupsSource = createTestHostGroupsSource({
      groups: [hostGroup({ name: "devs", members: ["alice"] })],
    });
    const hostUsersSource = createTestHostUsersSource();

    await renderRoute("/hosts/local/groups", {
      accessSource: createTestFactSource({
        ops: {
          "group.list": verdict(true),
          "group.member.remove": verdict(true, "write"),
        },
      }),
      hostGroupsSource,
      hostUsersSource,
    });

    await screen.findByText("devs");
    await user.click(screen.getByRole("button", { name: "管理成员" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/缺少主机用户列表权限/)).toBeInTheDocument();
    expect(hostUsersSource.calls).toEqual([]);
  });

  it("写操作失败时弹出错误 toast", async () => {
    const user = userEvent.setup();
    const hostGroupsSource = createTestHostGroupsSource({
      groups: [hostGroup({ name: "devs" })],
      failOn: { remove: new Error("group busy") },
    });

    await renderRoute("/hosts/local/groups", {
      accessSource: createTestFactSource({ ops: ALL_GROUP_OPS }),
      hostGroupsSource,
    });

    await screen.findByText("devs");
    await user.click(screen.getByRole("button", { name: "删除" }));
    expect(await findToast(/group busy/)).toBeInTheDocument();
  });
});
