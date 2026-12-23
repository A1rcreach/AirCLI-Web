import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestAlertDeliverySource } from "./testing";
import { channelInfoToDraft, draftToCreateParams, draftToUpdateParams, emptyChannelDraft } from "./model";
import { AlertDeliveryPage } from "./AlertDeliveryPage";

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
          port: 587,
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

  it("渠道页支持一键测试投递并展示脱敏延迟结果", async () => {
    const user = userEvent.setup();
    const source = createTestAlertDeliverySource({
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
    });

    await renderWithProviders(<AlertDeliveryPage tab="channels" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    expect(await screen.findByText("ops-webhook")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "测试" }));
    expect(await screen.findByText("测试投递成功（42 ms）")).toBeInTheDocument();
  });
});

describe("AlertDeliveryPage", () => {
  it("渲染投递流水 KPI 条、游标分页与详情时间线", async () => {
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
          id: "del-1",
          channel_id: "ch-1",
          signal_id: "sig-1",
          group_key: "topic=monitor.alert",
          state: "dead",
          attempt: 3,
          next_attempt_at: 0,
          last_error: "502 bad gateway",
          created_at: 1700000000,
          updated_at: 1700000050,
        },
      ],
      nextCursor: "1700000000:del-1",
      deliveryDetail: {
        "del-1": {
          delivery: {
            id: "del-1",
            channel_id: "ch-1",
            signal_id: "sig-1",
            group_key: "topic=monitor.alert",
            state: "dead",
            attempt: 3,
            next_attempt_at: 0,
            last_error: "502 bad gateway",
            created_at: 1700000000,
            updated_at: 1700000050,
          },
          attempts: [
            {
              id: "att-1",
              delivery_id: "del-1",
              attempt: 1,
              outcome: "failed",
              status_code: 502,
              error: "502 bad gateway",
              latency_ms: 120,
              at: 1700000010,
            },
          ],
        },
      },
    });

    await renderWithProviders(<AlertDeliveryPage tab="deliveries" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    expect(await screen.findByText("7")).toBeInTheDocument();
    expect(screen.getByText("topic=monitor.alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "下一页" })).toBeEnabled();

    await user.click(screen.getByText("topic=monitor.alert"));
    expect(await screen.findByRole("heading", { name: "投递详情" })).toBeInTheDocument();
    expect(await screen.findByText("120 ms")).toBeInTheDocument();
  });

  it("路由页在无启用路由时展示显式无匹配提示，并支持交互式路由预览器", async () => {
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

    await renderWithProviders(<AlertDeliveryPage tab="routes" onTabChange={vi.fn()} />, {
      alertDeliverySource: source,
    });

    expect(await screen.findByText("当前无已启用的外送路由（默认不外发）")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "预览命中轨迹" }));
    expect(await screen.findByText("未命中任何已启用路由，此告警将不会外发。")).toBeInTheDocument();
  });
});
