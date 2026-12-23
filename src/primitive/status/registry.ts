/**
 * 全站状态、严重级别、投递生命周期、渠道类型与主题大类的单一真相注册表。
 * 严禁在业务组件内散落 switch-case 硬编码样式或文案键；所有映射均经 satisfies 编译期穷举校验。
 */

/** 与 BadgeTone 齐平的语义色调原语（不反向依赖 components 层）。 */
export type SemanticTone = "neutral" | "accent" | "success" | "warning" | "danger" | "info";

export const SEVERITIES = ["info", "warning", "error", "critical"] as const;
export type Severity = (typeof SEVERITIES)[number];

export const DELIVERY_STATES = ["queued", "leased", "sent", "failed", "dead", "cancelled"] as const;
export type DeliveryState = (typeof DELIVERY_STATES)[number];

export const CHANNEL_KINDS = ["webhook", "slack", "telegram", "smtp"] as const;
export type ChannelKind = (typeof CHANNEL_KINDS)[number];

export const ESCALATION_STATES = ["none", "armed", "fired", "cancelled"] as const;
export type EscalationState = (typeof ESCALATION_STATES)[number];

export const TOPIC_CATEGORIES = [
  "access",
  "cert",
  "control",
  "gateway",
  "journal",
  "monitor",
  "node",
  "notify",
  "secret",
  "service",
] as const;
export type TopicCategory = (typeof TOPIC_CATEGORIES)[number];

export const SEVERITY_TONE = {
  info: "info",
  warning: "warning",
  error: "danger",
  critical: "danger",
} as const satisfies Record<Severity, SemanticTone>;

export const SEVERITY_DOT_CLASS = {
  info: "bg-state-info",
  warning: "bg-state-warning",
  error: "bg-state-danger",
  critical: "bg-state-danger",
} as const satisfies Record<Severity, string>;

export const DELIVERY_STATE_TONE = {
  queued: "info",
  leased: "accent",
  sent: "success",
  failed: "warning",
  dead: "danger",
  cancelled: "neutral",
} as const satisfies Record<DeliveryState, SemanticTone>;

export const CHANNEL_KIND_TONE = {
  webhook: "accent",
  slack: "info",
  telegram: "info",
  smtp: "neutral",
} as const satisfies Record<ChannelKind, SemanticTone>;

export const ESCALATION_STATE_TONE = {
  none: "neutral",
  armed: "warning",
  fired: "danger",
  cancelled: "neutral",
} as const satisfies Record<EscalationState, SemanticTone>;

export const TOPIC_CATEGORY_KEY = {
  access: "inbox.topic.access",
  cert: "inbox.topic.cert",
  control: "inbox.topic.control",
  gateway: "inbox.topic.gateway",
  journal: "inbox.topic.journal",
  monitor: "inbox.topic.monitor",
  node: "inbox.topic.node",
  notify: "inbox.topic.notify",
  secret: "inbox.topic.secret",
  service: "inbox.topic.service",
} as const satisfies Record<TopicCategory, string>;

export type TopicCategoryKey = (typeof TOPIC_CATEGORY_KEY)[TopicCategory];

export function isSeverity(value: string): value is Severity {
  return (SEVERITIES as readonly string[]).includes(value);
}

export function isDeliveryState(value: string): value is DeliveryState {
  return (DELIVERY_STATES as readonly string[]).includes(value);
}

export function isChannelKind(value: string): value is ChannelKind {
  return (CHANNEL_KINDS as readonly string[]).includes(value);
}

export function isEscalationState(value: string): value is EscalationState {
  return (ESCALATION_STATES as readonly string[]).includes(value);
}

export function severityTone(value: string): SemanticTone {
  return isSeverity(value) ? SEVERITY_TONE[value] : "neutral";
}

export function severityDotClass(value: string): string {
  return isSeverity(value) ? SEVERITY_DOT_CLASS[value] : "bg-line";
}

export function deliveryStateTone(value: string): SemanticTone {
  return isDeliveryState(value) ? DELIVERY_STATE_TONE[value] : "neutral";
}

export function channelKindTone(value: string): SemanticTone {
  return isChannelKind(value) ? CHANNEL_KIND_TONE[value] : "neutral";
}

export function escalationStateTone(value: string): SemanticTone {
  return isEscalationState(value) ? ESCALATION_STATE_TONE[value] : "neutral";
}

export function topicCategoryKey(topic: string): TopicCategoryKey | null {
  const head = topic.split(".")[0] ?? "";
  if ((TOPIC_CATEGORIES as readonly string[]).includes(head)) {
    return TOPIC_CATEGORY_KEY[head as TopicCategory];
  }
  return null;
}
