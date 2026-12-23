import { describe, expect, it } from "vitest";
import {
  CHANNEL_KINDS,
  CHANNEL_KIND_TONE,
  DELIVERY_STATES,
  DELIVERY_STATE_TONE,
  ESCALATION_STATES,
  ESCALATION_STATE_TONE,
  SEVERITIES,
  SEVERITY_DOT_CLASS,
  SEVERITY_TONE,
  TOPIC_CATEGORIES,
  TOPIC_CATEGORY_KEY,
  channelKindTone,
  deliveryStateTone,
  escalationStateTone,
  severityDotClass,
  severityTone,
  topicCategoryKey,
} from "./registry";

describe("primitive/status/registry", () => {
  it("完整映射全部枚举值且对未知值安全降级", () => {
    for (const s of SEVERITIES) {
      expect(SEVERITY_TONE[s]).toBeTruthy();
      expect(SEVERITY_DOT_CLASS[s]).toMatch(/^bg-/);
      expect(severityTone(s)).toBe(SEVERITY_TONE[s]);
      expect(severityDotClass(s)).toBe(SEVERITY_DOT_CLASS[s]);
    }
    expect(severityTone("unknown")).toBe("neutral");
    expect(severityDotClass("unknown")).toBe("bg-line");

    for (const st of DELIVERY_STATES) {
      expect(deliveryStateTone(st)).toBe(DELIVERY_STATE_TONE[st]);
    }
    expect(deliveryStateTone("unknown")).toBe("neutral");

    for (const k of CHANNEL_KINDS) {
      expect(channelKindTone(k)).toBe(CHANNEL_KIND_TONE[k]);
    }
    expect(channelKindTone("unknown")).toBe("neutral");

    for (const e of ESCALATION_STATES) {
      expect(escalationStateTone(e)).toBe(ESCALATION_STATE_TONE[e]);
    }
    expect(escalationStateTone("unknown")).toBe("neutral");
  });

  it("按主题大类映射 i18n 键并覆盖 node 与 notify 外送主题", () => {
    for (const cat of TOPIC_CATEGORIES) {
      expect(TOPIC_CATEGORY_KEY[cat]).toBe(`inbox.topic.${cat}`);
    }
    expect(topicCategoryKey("node.offline")).toBe("inbox.topic.node");
    expect(topicCategoryKey("notify.spoke.overflow")).toBe("inbox.topic.notify");
    expect(topicCategoryKey("notify.spoke.abuse")).toBe("inbox.topic.notify");
    expect(topicCategoryKey("notify.delivery.dead")).toBe("inbox.topic.notify");
    expect(topicCategoryKey("cert.expiring")).toBe("inbox.topic.cert");
    expect(topicCategoryKey("custom.unknown")).toBeNull();
  });
});
