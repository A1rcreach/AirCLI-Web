import { describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { MatcherEditor } from "../../components/composite/MatcherEditor";
import { validateMatcher } from "../../components/composite/matcher-validation";
import { createControlNotificationSource } from "../notifications/source";
import { createFakeTransport } from "../../testing/fake-transport";
import { createTestAlertDeliverySource } from "./testing";
import {
  channelInfoToDraft,
  draftToCreateParams,
  draftToUpdateParams,
  emptyChannelDraft,
  parseHeaderLines,
  summarizeBatchOutcomes,
  validateChannelDraft,
} from "./model";
import { AlertDeliveryPage } from "./AlertDeliveryPage";
import type { NotifyChannelInfo } from "../../contract/contract";
import { findToast, getToast } from "../../testing/toast";

describe("alert-delivery/model", () => {
  it("编辑渠道时不回显密钥且留空提交省略 secret 字段", () => {
    const draft = channelInfoToDraft({
      id: "ch-tg",
      name: "ops-tg",
      kind: "telegram",
      enabled: true,
      config: { chat_id: "-100123", locale: "zh-CN" },
      has_secret: true,
      created_at: 1700000000,
      updated_at: 1700000000,
    });
    expect(draft.kind).toBe("telegram");
    if (draft.kind === "telegram") {
      expect(draft.config.chatId).toBe("-100123");
      expect(draft.secret.botToken).toBe("");
    }

    const updateWithoutSecret = draftToUpdateParams("ch-tg", draft);
    expect(updateWithoutSecret.secret).toBeUndefined();
    expect(updateWithoutSecret.state).toBe("enabled");

    if (draft.kind === "telegram") {
      const updateWithSecret = draftToUpdateParams("ch-tg", {
        ...draft,
        secret: { botToken: "12345:SECRET" },
      });
      expect(updateWithSecret.secret).toEqual({ bot_token: "12345:SECRET" });
    }
  });

  it("SMTP 创建参数按 Discriminated Union 序列化 config 与可选 secret", () => {
    const smtp = emptyChannelDraft("smtp", "mail-ops");
    expect(smtp.kind).toBe("smtp");
    if (smtp.kind === "smtp") {
      const created = draftToCreateParams({
        ...smtp,
        config: {
          ...smtp.config,
          host: "smtp.example.com",
          portText: "587",
          from: "alerts@example.com",
          toText: "a@example.com, b@example.com",
          tlsMode: "starttls",
        },
        secret: { password: "pw" },
      });
      expect(created.kind).toBe("smtp");
      expect(created.config).toEqual({
        host: "smtp.example.com",
        port: 587,
        from: "alerts@example.com",
        to: ["a@example.com", "b@example.com"],
        tls_mode: "starttls",
      });
      expect(created.secret).toEqual({ password: "pw" });
    }
  });

  it("零类兼容兜底：未知 kind、缺失 config 或非法 SMTP tls_mode/port 显式抛错", () => {
    expect(() =>
      channelInfoToDraft({
        id: "ch-bad",
        name: "bad",
        kind: "pagerduty",
        enabled: true,
        config: {},
        has_secret: false,
        created_at: 1,
        updated_at: 1,
      }),
    ).toThrow(/Unknown channel kind/);

    expect(() =>
      channelInfoToDraft({
        id: "ch-no-config",
        name: "no-config",
        kind: "webhook",
        enabled: true,
        has_secret: false,
        created_at: 1,
        updated_at: 1,
      } as unknown as NotifyChannelInfo),
    ).toThrow(/Expected object/);

    expect(() =>
      channelInfoToDraft({
        id: "ch-smtp-tls",
        name: "bad-tls",
        kind: "smtp",
        enabled: true,
        config: { host: "smtp.example.com", port: 587, from: "a@b.com", to: ["c@d.com"], tls_mode: "invalid" },
        has_secret: false,
        created_at: 1,
        updated_at: 1,
      }),
    ).toThrow(/Invalid smtp tls_mode/);

    expect(() =>
      channelInfoToDraft({
        id: "ch-smtp-port",
        name: "bad-port",
        kind: "smtp",
        enabled: true,
        config: { host: "smtp.example.com", from: "a@b.com", to: ["c@d.com"], tls_mode: "starttls" },
        has_secret: false,
        created_at: 1,
        updated_at: 1,
      }),
    ).toThrow(/Invalid smtp port/);
  });

  it("严格校验自定义请求头、Webhook URL、Telegram Token 与 SMTP plain_local_only", () => {
    const missingColon = parseHeaderLines("X-Ok: 1\nBadHeaderLine");
    expect(missingColon).toEqual({ ok: false, error: { code: "missing_colon", line: 2 } });

    const tooMany = parseHeaderLines(Array.from({ length: 17 }, (_, i) => `X-H-${i}: v`).join("\n"));
    expect(tooMany).toEqual({ ok: false, error: { code: "too_many" } });

    const wh = emptyChannelDraft("webhook", "a".repeat(65));
    if (wh.kind === "webhook") {
      const errs = validateChannelDraft(
        {
          ...wh,
          config: { ...wh.config, url: "https://user:pass@hooks.example.com/a", headersText: "InvalidLine" },
        },
        "create",
      );
      expect(errs.name).toBe("length");
      expect(errs.webhookUrl).toBe("userinfo");
      expect(errs.webhookHeaders).toEqual({ code: "missing_colon", line: 1 });
    }

    const tg = emptyChannelDraft("telegram", "ops-tg");
    if (tg.kind === "telegram") {
      const createErrs = validateChannelDraft(tg, "create");
      expect(createErrs.telegramChatId).toBe("required");
      expect(createErrs.telegramToken).toBe("required");

      const badTok = validateChannelDraft(
        { ...tg, config: { ...tg.config, chatId: "-100" }, secret: { botToken: "bad token!" } },
        "create",
      );
      expect(badTok.telegramToken).toBe("invalid");
    }

    const smtp = emptyChannelDraft("smtp", "ops-smtp");
    if (smtp.kind === "smtp") {
      const errs = validateChannelDraft(
        {
          ...smtp,
          config: {
            ...smtp.config,
            host: "smtp.example.com",
            portText: "",
            from: "alerts@example.com",
            toText: "a@example.com",
            tlsMode: "plain_local_only",
          },
        },
        "create",
      );
      expect(errs.smtpPort).toBe("range");
      expect(errs.smtpTlsMode).toBe("plain_loopback");
    }
  });

  it("summarizeBatchOutcomes 精准统计成功数、跳过数与去重原因", () => {
    const summary = summarizeBatchOutcomes(
      [
        { id: "d1", status: "replayed" },
        { id: "d2", status: "skipped", reason: "delivery is not in dead state" },
        { id: "d3", status: "skipped", reason: "delivery is not in dead state" },
        { id: "d4", status: "skipped", reason: "channel is disabled or deleted" },
      ],
      "replayed",
    );
    expect(summary).toEqual({
      succeeded: 1,
      skipped: 3,
      reasons: ["delivery is not in dead state", "channel is disabled or deleted"],
    });
  });

  it("notifications/source 不再把未知 severity 静默吞成 info", async () => {
    const transport = createFakeTransport(() => ({
          notifications: [
            {
              id: 1,
              topic: "monitor.alert",
              severity: "unknown_level",
              subject: "n1",
              title: { key: "k" },
              body: { key: "b" },
              audience: "all",
              count: 1,
              created_at: 1700000000,
              last_at: 1700000000,
              read: false,
              read_at: 0,
            },
          ],
        }));

    const source = createControlNotificationSource(transport);
    await expect(source.list(10)).rejects.toThrow(/Invalid notification severity/);
  });

  it("MatcherEditor 对 Go RE2 (?P<name>...) 不误报无效正则并提示 RE2 语法", async () => {
    expect(validateMatcher({ name: "topic", op: "=~", pattern: "(?P<svc>monitor)\\..*" }, 0)).toBeNull();

    await renderWithProviders(
      <MatcherEditor
        label="条件"
        value={[{ name: "topic", op: "=~", pattern: "(?P<svc>monitor)\\..*" }]}
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByText(/Go RE2 语法全串编译/)).toBeInTheDocument();
    expect(screen.getByText(/命名捕获组/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("AlertDeliveryPage", () => {
  it("渠道页支持测试投递、关闭弹窗清空内存密钥，且切换同类型渠道重置 WriteOnlySecretField 状态", async () => {
    const user = userEvent.setup();
    const source = createTestAlertDeliverySource({
      channels: [
        {
          id: "ch-1",
          name: "ops-webhook-1",
          kind: "webhook",
          enabled: true,
          config: { url: "https://hooks.example.com/a" },
          has_secret: true,
          created_at: 1700000000,
          updated_at: 1700000000,
        },
        {
          id: "ch-2",
          name: "ops-webhook-2",
          kind: "webhook",
          enabled: true,
          config: { url: "https://hooks.example.com/b" },
          has_secret: true,
          created_at: 1700000000,
          updated_at: 1700000000,
        },
      ],
    });

    await renderWithProviders(<AlertDeliveryPage tab="channels" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    expect(await screen.findByText("ops-webhook-1")).toBeInTheDocument();
    const [firstTestBtn] = screen.getAllByRole("button", { name: "测试" });
    if (!firstTestBtn) throw new Error("missing test button");
    await user.click(firstTestBtn);
    expect(await screen.findByText("测试投递成功（42 ms）")).toBeInTheDocument();

    // 打开新建弹窗输入密钥后取消，再次打开必须为空
    await user.click(screen.getByRole("button", { name: "新建渠道" }));
    const secretInput = screen.getByLabelText("HMAC 签名密钥（可选）");
    await user.type(secretInput, "super-secret-value");
    expect(secretInput).toHaveValue("super-secret-value");
    await user.click(screen.getByRole("button", { name: "取消" }));

    await user.click(screen.getByRole("button", { name: "新建渠道" }));
    expect(screen.getByLabelText("HMAC 签名密钥（可选）")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "取消" }));

    // 编辑第一个 webhook 并展开「替换密钥」，关闭后再编辑第二个 webhook 时应重置为「已配置」态
    const [firstEditBtn, secondEditBtn] = screen.getAllByRole("button", { name: "编辑渠道" });
    if (!firstEditBtn || !secondEditBtn) throw new Error("missing edit buttons");
    await user.click(firstEditBtn);
    await user.click(screen.getByRole("button", { name: "替换密钥" }));
    expect(screen.getByRole("button", { name: "取消替换（保持原密钥）" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "取消" }));

    await user.click(secondEditBtn);
    expect(screen.getByRole("button", { name: "替换密钥" })).toBeInTheDocument();
  });

  it("投递流水单条按钮按状态禁用，批量重放如实展示 outcomes 跳过计数与原因并重置分页", async () => {
    const user = userEvent.setup();
    const source = createTestAlertDeliverySource({
      pipelineStatus: {
        queue_by_state: { queued: 3, sent: 12 },
        dead_count: 2,
        active_signals: 7,
        spoke_lag_max: 4,
        spoke_overflow_nodes: 1,
        kinds: [{ kind: "webhook", total: 1, enabled: 1, open_circuits: 0 }],
      },
      channels: [
        {
          id: "ch-1",
          name: "ops-webhook",
          kind: "webhook",
          enabled: true,
          config: { url: "https://hooks.example.com/a" },
          has_secret: true,
          created_at: 1700000000,
          updated_at: 1700000000,
        },
      ],
      deliveries: [
        {
          id: "del-dead",
          channel_id: "ch-1",
          signal_id: "sig-1",
          group_key: "topic=dead.alert",
          state: "dead",
          attempt: 3,
          next_attempt_at: 0,
          last_error: "502 bad gateway",
          created_at: 1700000000,
          updated_at: 1700000050,
        },
        {
          id: "del-queued",
          channel_id: "ch-1",
          signal_id: "sig-2",
          group_key: "topic=queued.alert",
          state: "queued",
          attempt: 0,
          next_attempt_at: 1700000100,
          created_at: 1700000001,
          updated_at: 1700000051,
        },
        {
          id: "del-sent",
          channel_id: "ch-1",
          signal_id: "sig-3",
          group_key: "topic=sent.alert",
          state: "sent",
          attempt: 1,
          next_attempt_at: 0,
          created_at: 1700000002,
          updated_at: 1700000052,
        },
      ],
      nextCursor: "1700000000:del-sent",
    });

    vi.spyOn(source, "replayDeliveries").mockResolvedValue({
      outcomes: [
        { id: "del-dead", status: "replayed" },
        { id: "del-queued", status: "skipped", reason: "delivery is not in dead state" },
      ],
    });

    await renderWithProviders(<AlertDeliveryPage tab="deliveries" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    expect(await screen.findByText("topic=dead.alert")).toBeInTheDocument();

    // sent 状态：重放与放弃均禁用
    await user.click(screen.getByText("topic=sent.alert"));
    expect(await screen.findByRole("heading", { name: "投递详情" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重放此条" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "放弃此条" })).toBeDisabled();
    await user.keyboard("{Escape}");

    // queued 状态：重放禁用、放弃可用
    await user.click(screen.getByText("topic=queued.alert"));
    expect(await screen.findByRole("heading", { name: "投递详情" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重放此条" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "放弃此条" })).toBeEnabled();
    await user.keyboard("{Escape}");

    // dead 状态：重放与放弃均可用
    await user.click(screen.getByText("topic=dead.alert"));
    expect(await screen.findByRole("heading", { name: "投递详情" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "重放此条" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "放弃此条" })).toBeEnabled();
    await user.keyboard("{Escape}");

    // 翻到第 2 页后勾选 2 条执行批量重放：应展示真实 partial 计数并重置回第 1 页
    await user.click(screen.getByRole("button", { name: "下一页" }));
    expect(await screen.findByText(/第 2 页/)).toBeInTheDocument();

    const [cb0, cb1] = screen.getAllByRole("checkbox", { name: "选择" });
    if (!cb0 || !cb1) throw new Error("missing checkboxes");
    await user.click(cb0);
    await user.click(cb1);
    await user.click(screen.getByRole("button", { name: "批量重放" }));
    await user.click(screen.getByRole("button", { name: "确认" }));

    expect(await findToast("已重放 1 条，跳过 1 条")).toBeInTheDocument();
    expect(getToast(/delivery is not in dead state/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(/第 1 页/)).toBeInTheDocument());
  });

  it("路由页编辑清空 group_by 与升级配置会显式提交空数组与 0，且升级延迟 > 0 未选渠道时阻止保存", async () => {
    const user = userEvent.setup();
    const source = createTestAlertDeliverySource({
      channels: [
        {
          id: "ch-1",
          name: "ops-webhook",
          kind: "webhook",
          enabled: true,
          config: { url: "https://hooks.example.com/a" },
          has_secret: false,
          created_at: 1700000000,
          updated_at: 1700000000,
        },
      ],
      routes: [
        {
          id: "rt-1",
          name: "crit-route",
          priority: 10,
          enabled: true,
          matchers: [],
          channel_ids: ["ch-1"],
          continue_chain: false,
          group_by: ["topic", "node_id"],
          group_wait_sec: 30,
          repeat_interval_sec: 3600,
          escalate_after_sec: 300,
          escalate_channel_ids: ["ch-1"],
          created_at: 1700000000,
          updated_at: 1700000000,
        },
      ],
    });
    const updateSpy = vi.spyOn(source, "updateRoute");

    await renderWithProviders(<AlertDeliveryPage tab="routes" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    expect(await screen.findByText("crit-route")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "编辑路由" }));

    // 先取消升级渠道但保留延迟 300：应阻止保存并提示错误
    const escalateGroup = screen.getByText("升级目标渠道").parentElement;
    const escCheckbox = escalateGroup?.querySelector('input[type="checkbox"]') as HTMLInputElement | null;
    if (!escCheckbox) throw new Error("missing escalation checkbox");
    await user.click(escCheckbox);
    await user.click(screen.getByRole("button", { name: "保存" }));
    expect(screen.getByText("设置升级延迟大于 0 时，必须至少选择一个升级目标渠道")).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    // 清空 group_by、将 repeat_interval 设为 0、将 escalate_after 设为 0 后保存
    const groupByInput = screen.getByLabelText("分组标签（逗号分隔，留空用默认分组）");
    await user.clear(groupByInput);
    const repeatInput = screen.getByLabelText("重复通知间隔（秒）");
    await user.clear(repeatInput);
    await user.type(repeatInput, "0");
    const escalateInput = screen.getByLabelText("未恢复升级延迟（秒，0 表示不升级）");
    await user.clear(escalateInput);
    await user.type(escalateInput, "0");

    await user.click(screen.getByRole("button", { name: "保存" }));
    await waitFor(() => expect(updateSpy).toHaveBeenCalledTimes(1));
    expect(updateSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "rt-1",
        group_by: [],
        repeat_interval_sec: 0,
        escalate_after_sec: 0,
        escalate_channel_ids: [],
      }),
    );
  });

  it("路由预览器使用专属无匹配徽标、同时展示静默与抑制徽标，且修改输入时清空上次预览", async () => {
    const user = userEvent.setup();
    const source = createTestAlertDeliverySource({
      routes: [],
      previewResult: {
        matched_route_ids: [],
        channel_ids: [],
        group_key: "",
        group_wait_sec: 0,
        repeat_interval_sec: 0,
        silenced: false,
        inhibited: false,
      },
    });
    const previewSpy = vi.spyOn(source, "previewRoute");

    await renderWithProviders(<AlertDeliveryPage tab="routes" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    await user.click(screen.getByRole("button", { name: "预览命中轨迹" }));
    expect(await screen.findByText("无匹配")).toBeInTheDocument();
    expect(screen.getByText("未命中任何已启用路由，此告警将不会外发。")).toBeInTheDocument();

    // 模拟同时被静默与抑制
    previewSpy.mockResolvedValueOnce({
      matched_route_ids: ["rt-1"],
      channel_ids: ["ch-1"],
      group_key: "topic=monitor.alert",
      group_wait_sec: 30,
      repeat_interval_sec: 3600,
      silenced: true,
      silence_id: "sil-9",
      inhibited: true,
      inhibit_rule_id: "inh-4",
    });

    await user.click(screen.getByRole("button", { name: "预览命中轨迹" }));
    expect(await screen.findByText("已被静默抑制（静默 ID：sil-9）")).toBeInTheDocument();
    expect(screen.getByText("已被抑制规则拦截（规则：inh-4）")).toBeInTheDocument();

    // 修改指纹输入应清空上次预览结果
    await user.type(screen.getByPlaceholderText("信号指纹（可选，用于演练抑制规则）"), "fp-1");
    expect(screen.queryByText("已被静默抑制（静默 ID：sil-9）")).toBeNull();
  });

  it("静默与抑制页按 Unix 秒准确区分待生效/生效中/已过期三态，且编辑抑制规则清空 equal_labels 会显式提交 []", async () => {
    const user = userEvent.setup();
    const nowSec = Math.floor(Date.now() / 1000);
    const source = createTestAlertDeliverySource({
      silences: [
        {
          id: "sil-scheduled",
          matchers: [{ name: "topic", op: "=", pattern: "future" }],
          starts_at: nowSec + 3600,
          ends_at: nowSec + 7200,
          comment: "future",
          created_by: "ops",
          created_at: nowSec - 10,
          updated_at: nowSec - 10,
        },
        {
          id: "sil-active",
          matchers: [{ name: "topic", op: "=", pattern: "live" }],
          starts_at: nowSec - 600,
          ends_at: nowSec + 600,
          comment: "live",
          created_by: "ops",
          created_at: nowSec - 600,
          updated_at: nowSec - 600,
        },
        {
          id: "sil-expired",
          matchers: [{ name: "topic", op: "=", pattern: "old" }],
          starts_at: nowSec - 7200,
          ends_at: nowSec - 3600,
          comment: "old",
          created_by: "ops",
          created_at: nowSec - 7200,
          updated_at: nowSec - 7200,
        },
      ],
      inhibits: [
        {
          id: "inh-1",
          name: "node-down-inhibits",
          enabled: true,
          source_matchers: [{ name: "topic", op: "=", pattern: "node.offline" }],
          target_matchers: [{ name: "topic", op: "=~", pattern: "monitor\\..*" }],
          equal_labels: ["node_id"],
          created_at: nowSec - 100,
          updated_at: nowSec - 100,
        },
      ],
    });
    const updateInhibitSpy = vi.spyOn(source, "updateInhibit");

    await renderWithProviders(<AlertDeliveryPage tab="policies" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    expect(await screen.findByText("待生效")).toBeInTheDocument();
    expect(screen.getByText("生效中")).toBeInTheDocument();
    expect(screen.getByText("已过期")).toBeInTheDocument();

    // 已过期行带 muted 置灰类
    const expiredRow = screen.getByText("已过期").closest("tr");
    expect(expiredRow?.className).toContain("text-fg-tertiary");

    // 编辑抑制规则并清空 equal_labels，断言提交 payload 包含 equal_labels: []
    await user.click(screen.getByRole("button", { name: "编辑抑制规则" }));
    const eqInput = screen.getByLabelText("需相等的标签（逗号分隔，如 node_id）");
    await user.clear(eqInput);
    await user.click(screen.getByRole("button", { name: "保存" }));

    await waitFor(() => expect(updateInhibitSpy).toHaveBeenCalledTimes(1));
    expect(updateInhibitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: "inh-1",
        equal_labels: [],
      }),
    );
  });
});
