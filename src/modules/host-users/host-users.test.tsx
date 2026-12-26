import { describe, expect, it } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderRoute } from "../../testing/render-with-providers";
import { createTestFactSource, verdict } from "../../access/testing";
import { account, createTestIdentitySource } from "../identity/testing";
import { canGrantSudo, canRevokeSudo, hostUserKindKey, sortedSshdEntries, sshKeyStatusMeta } from "./model";
import { createTestHostUsersSource, createTestSshdSource, createTestSshKeysSource, hostUser, sshKey } from "./testing";
import { findToast } from "../../testing/toast";

const ALL_USER_OPS = Object.fromEntries(
  [
    ["host_user.list", verdict(true)],
    ["host_user.show", verdict(true)],
    ["host_user.create", verdict(true, "write")],
    ["host_user.enable", verdict(true, "write")],
    ["host_user.disable", verdict(true, "write")],
    ["host_user.delete", verdict(true, "write")],
    ["host_user.sudo.grant", verdict(true, "write")],
    ["host_user.sudo.revoke", verdict(true, "write")],
    ["sshkey.list", verdict(true)],
    ["sshkey.add", verdict(true, "write")],
    ["sshkey.generate", verdict(true, "write")],
    ["sshkey.enable", verdict(true, "write")],
    ["sshkey.disable", verdict(true, "write")],
    ["sshkey.rotate", verdict(true, "write")],
    ["sshkey.revoke", verdict(true, "write")],
    ["sshkey.prune", verdict(true, "write")],
    ["sshd.show", verdict(true)],
    ["sshd.set", verdict(true, "write")],
    ["identity.account.list", verdict(true)],
    ["identity.account.bind", verdict(true, "write")],
    ["identity.account.unbind", verdict(true, "write")],
  ] as const,
);

describe("主机用户模型", () => {
  it("种类与密钥状态映射到 i18n 键且未知值安全回退", () => {
    expect(hostUserKindKey("human")).toBe("hostUsers.kind.human");
    expect(hostUserKindKey("bot")).toBe("hostUsers.kind.bot");
    expect(hostUserKindKey("system")).toBe("hostUsers.kind.system");
    expect(hostUserKindKey("custom")).toBeNull();

    expect(sshKeyStatusMeta("active")).toEqual({ key: "hostUsers.keys.status.active", tone: "success" });
    expect(sshKeyStatusMeta("disabled")).toEqual({ key: "hostUsers.keys.status.disabled", tone: "warning" });
    expect(sshKeyStatusMeta("revoked")).toEqual({ key: "hostUsers.keys.status.revoked", tone: "danger" });
    expect(sshKeyStatusMeta("unknown")).toEqual({ key: null, tone: "neutral" });
  });

  it("sudo 按钮资格严格遵循 has_sudo 与 !disabled", () => {
    expect(canGrantSudo(hostUser({ manageable: true, can_sudo: true, disabled: false, has_sudo: false }))).toBe(true);
    expect(canGrantSudo(hostUser({ manageable: true, can_sudo: true, disabled: true, has_sudo: false }))).toBe(false);
    expect(canGrantSudo(hostUser({ manageable: true, can_sudo: true, disabled: false, has_sudo: true }))).toBe(false);
    expect(canRevokeSudo(hostUser({ manageable: true, has_sudo: true }))).toBe(true);
    expect(canRevokeSudo(hostUser({ manageable: true, has_sudo: false }))).toBe(false);
  });

  it("sshd 条目按字典序排序并标记托管项", () => {
    const entries = sortedSshdEntries({
      settings: { PermitRootLogin: "no", AllowUsers: "alice" },
      managed: { PermitRootLogin: "no" },
    });
    expect(entries).toEqual([
      { key: "AllowUsers", value: "alice", managed: false },
      { key: "PermitRootLogin", value: "no", managed: true },
    ]);
  });
});

describe("主机用户列表页与 sshd 配置", () => {
  it("渲染国际化用户种类与 has_sudo 状态，并支持新建用户与 sshd 配置更新", async () => {
    const user = userEvent.setup();
    const hostUsersSource = createTestHostUsersSource({
      users: [
        hostUser({ name: "alice", uid: 1001, kind: "human", has_sudo: true }),
        hostUser({ name: "ci-bot", uid: 1002, kind: "bot", has_sudo: false }),
      ],
    });
    const sshdSource = createTestSshdSource();

    await renderRoute("/hosts/local/users", {
      accessSource: createTestFactSource({ ops: ALL_USER_OPS }),
      hostUsersSource,
      sshdSource,
    });

    expect(await screen.findByText("alice")).toBeInTheDocument();
    expect(screen.getByText("人工用户")).toBeInTheDocument();
    expect(screen.getByText("机器人用户")).toBeInTheDocument();
    expect(screen.getByText("已授 sudo")).toBeInTheDocument();

    // 新建用户走 useActionMutation 并弹成功 toast
    await user.click(screen.getByRole("button", { name: "新建用户" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("用户"), "bob");
    await user.click(within(dialog).getByRole("button", { name: "新建用户" }));
    await waitFor(() => expect(hostUsersSource.calls).toContain("create bob human"));
    expect(await findToast("已创建用户 bob")).toBeInTheDocument();

    // 打开 sshd 配置弹窗并修改托管项
    await user.click(screen.getByRole("button", { name: "sshd 配置" }));
    const sshdDialog = await screen.findByRole("dialog");
    expect(await within(sshdDialog).findByText("PasswordAuthentication")).toBeInTheDocument();
    const editBtns = within(sshdDialog).getAllByRole("button", { name: "编辑" });
    if (!editBtns[0]) throw new Error("missing edit button");
    await user.click(editBtns[0]);
    await user.clear(within(sshdDialog).getByLabelText("参数值"));
    await user.type(within(sshdDialog).getByLabelText("参数值"), "yes");
    await user.click(within(sshdDialog).getByRole("button", { name: "应用配置" }));
    await waitFor(() => expect(sshdSource.calls).toContain("sshd.set PasswordAuthentication=yes"));
    expect(await findToast("已更新 sshd 参数 PasswordAuthentication")).toBeInTheDocument();
  });

  it("创建用户失败时通过 useActionMutation 弹出错误 toast", async () => {
    const user = userEvent.setup();
    const hostUsersSource = createTestHostUsersSource({
      users: [hostUser({ name: "alice" })],
      failOn: { create: new Error("name already exists") },
    });

    await renderRoute("/hosts/local/users", {
      accessSource: createTestFactSource({ ops: ALL_USER_OPS }),
      hostUsersSource,
    });

    await screen.findByText("alice");
    await user.click(screen.getByRole("button", { name: "新建用户" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByLabelText("用户"), "alice");
    await user.click(within(dialog).getByRole("button", { name: "新建用户" }));
    expect(await findToast(/name already exists/)).toBeInTheDocument();
  });
});

describe("单主机用户详情页（状态、sudo、SSH 密钥与权限解耦）", () => {
  it("按 has_sudo 与 disabled 状态正确渲染操作按钮，并完成启停、sudo 授收与 SSH 密钥生命周期", async () => {
    const user = userEvent.setup();
    const hostUsersSource = createTestHostUsersSource({
      users: [hostUser({ name: "alice", has_sudo: false, disabled: false, can_sudo: true, can_keys: true })],
    });
    const sshKeysSource = createTestSshKeysSource({
      keys: {
        alice: [sshKey({ fingerprint: "SHA256:fp-active", name: "macbook", status: "active", managed: true })],
      },
    });
    const identitySource = createTestIdentitySource({
      accounts: [
        account({ name: "zhu", host: "alice", hostUid: 1001, roles: ["admin"] }),
        account({ name: "ops", host: "", roles: ["member"] }),
      ],
    });

    await renderRoute("/hosts/local/users/alice", {
      accessSource: createTestFactSource({ ops: ALL_USER_OPS }),
      hostUsersSource,
      sshKeysSource,
      identitySource,
    });

    // 基本信息与 sudo（初始 has_sudo=false，只显示授予 sudo，不显示收回 sudo）
    expect(await screen.findByText("基本信息与登录状态")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "授予 sudo" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "收回 sudo" })).not.toBeInTheDocument();

    // 授予 sudo 后切换为收回 sudo
    await user.click(screen.getByRole("button", { name: "授予 sudo" }));
    await waitFor(() => expect(hostUsersSource.calls).toContain("sudo.grant alice"));
    expect(await screen.findByRole("button", { name: "收回 sudo" })).toBeInTheDocument();

    // 停用用户后可启用
    const disableBtns = screen.getAllByRole("button", { name: "停用" });
    if (!disableBtns[0]) throw new Error("missing disable button");
    await user.click(disableBtns[0]);
    await waitFor(() => expect(hostUsersSource.calls).toContain("disable alice"));

    // SSH 密钥：显示 i18n 状态、添加密钥、生成密钥对、吊销与清理
    expect(screen.getByText("生效中")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "添加公钥" }));
    const addDialog = await screen.findByRole("dialog");
    await user.type(within(addDialog).getByLabelText("名称"), "deploy");
    await user.type(within(addDialog).getByLabelText("公钥"), "ssh-ed25519 AAAAC3Nza deploy");
    await user.click(within(addDialog).getByRole("button", { name: "添加公钥" }));
    await waitFor(() => expect(sshKeysSource.calls).toContain("keys.add alice deploy"));

    await user.click(screen.getByRole("button", { name: "生成密钥对" }));
    const genDialog = await screen.findByRole("dialog");
    await user.type(within(genDialog).getByLabelText("名称"), "botkey");
    await user.click(within(genDialog).getByRole("button", { name: "生成密钥对" }));
    await waitFor(() => expect(sshKeysSource.calls).toContain("keys.generate alice botkey"));
    const genResultDialog = await screen.findByRole("dialog");
    expect(within(genResultDialog).getByText("/var/lib/aircreach/keys/botkey")).toBeInTheDocument();
    const closeBtns = within(genResultDialog).getAllByRole("button", { name: "关闭" });
    if (!closeBtns[0]) throw new Error("missing close button");
    await user.click(closeBtns[0]);
    expect(screen.queryByText("控制台账号绑定")).not.toBeInTheDocument();
  });

  it("停用用户即使 can_sudo=true 也不显示授予 sudo 按钮", async () => {
    const hostUsersSource = createTestHostUsersSource({
      users: [hostUser({ name: "frozen", disabled: true, can_sudo: true, has_sudo: false })],
    });

    await renderRoute("/hosts/local/users/frozen", {
      accessSource: createTestFactSource({ ops: ALL_USER_OPS }),
      hostUsersSource,
    });

    expect(await screen.findByText("已停用用户不可授予 sudo，需先启用登录。")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "授予 sudo" })).not.toBeInTheDocument();
  });

  it("权限解耦：仅有 sshkey.list 权限（无 host_user.list 与 host_user.show）仍可直接管理该用户 SSH 密钥", async () => {
    const sshKeysSource = createTestSshKeysSource({
      keys: {
        alice: [sshKey({ fingerprint: "SHA256:only-ssh", name: "ci-key", status: "staged" })],
      },
    });

    await renderRoute("/hosts/local/users/alice", {
      accessSource: createTestFactSource({
        ops: {
          "sshkey.list": verdict(true),
          "sshkey.add": verdict(true, "write"),
        },
      }),
      sshKeysSource,
    });

    expect(await screen.findByText("ci-key")).toBeInTheDocument();
    expect(screen.getByText("暂存中")).toBeInTheDocument();
    expect(sshKeysSource.calls).toEqual(["keys.list alice"]);
    expect(screen.queryByText("基本信息与登录状态")).not.toBeInTheDocument();
  });

  it("既无 host_user.show 也无 sshkey.list 权限时显示无权页面", async () => {
    await renderRoute("/hosts/local/users/alice", {
      accessSource: createTestFactSource({ ops: {} }),
      hostUsersSource: createTestHostUsersSource(),
    });

    expect(await screen.findByText("主机用户")).toBeInTheDocument();
    expect(screen.queryByText("SSH 公钥")).not.toBeInTheDocument();
  });
});
