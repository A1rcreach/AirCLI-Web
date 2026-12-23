import type {
  NotifyChannelCreateParams,
  NotifyChannelInfo,
  NotifyChannelUpdateParams,
  NotifyMatcherSpec,
} from "../../contract/contract";
import type { ChannelKind } from "../../primitive/status";
import { shouldSendSecret } from "../../components/composite/WriteOnlySecretField";

export type SmtpTlsMode = "starttls" | "smtps" | "plain_local_only";

export interface WebhookConfigModel {
  readonly url: string;
  readonly locale: string;
  readonly headersText: string;
  readonly payloadTemplate: string;
}

export interface SlackConfigModel {
  readonly locale: string;
}

export interface TelegramConfigModel {
  readonly chatId: string;
  readonly locale: string;
}

export interface SmtpConfigModel {
  readonly host: string;
  readonly port: number;
  readonly from: string;
  readonly toText: string;
  readonly username: string;
  readonly tlsMode: SmtpTlsMode;
  readonly locale: string;
}

/** 严格可辨识联合：四类外送渠道的非密钥配置与只写密钥清晰拆分。 */
export type ChannelDraft =
  | {
      readonly kind: "webhook";
      readonly name: string;
      readonly enabled: boolean;
      readonly config: WebhookConfigModel;
      readonly secret: { readonly signingSecret: string };
    }
  | {
      readonly kind: "slack";
      readonly name: string;
      readonly enabled: boolean;
      readonly config: SlackConfigModel;
      readonly secret: { readonly webhookUrl: string };
    }
  | {
      readonly kind: "telegram";
      readonly name: string;
      readonly enabled: boolean;
      readonly config: TelegramConfigModel;
      readonly secret: { readonly botToken: string };
    }
  | {
      readonly kind: "smtp";
      readonly name: string;
      readonly enabled: boolean;
      readonly config: SmtpConfigModel;
      readonly secret: { readonly password: string };
    };

export function emptyChannelDraft(kind: ChannelKind, name = "", enabled = true): ChannelDraft {
  switch (kind) {
    case "webhook":
      return {
        kind: "webhook",
        name,
        enabled,
        config: { url: "", locale: "", headersText: "", payloadTemplate: "" },
        secret: { signingSecret: "" },
      };
    case "slack":
      return {
        kind: "slack",
        name,
        enabled,
        config: { locale: "" },
        secret: { webhookUrl: "" },
      };
    case "telegram":
      return {
        kind: "telegram",
        name,
        enabled,
        config: { chatId: "", locale: "" },
        secret: { botToken: "" },
      };
    case "smtp":
      return {
        kind: "smtp",
        name,
        enabled,
        config: { host: "", port: 587, from: "", toText: "", username: "", tlsMode: "starttls", locale: "" },
        secret: { password: "" },
      };
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function strField(obj: Record<string, unknown>, key: string, fallback = ""): string {
  const v = obj[key];
  return typeof v === "string" ? v : fallback;
}

function strArrayField(obj: Record<string, unknown>, key: string): string[] {
  const v = obj[key];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function strMapField(obj: Record<string, unknown>, key: string): Record<string, string> {
  const rec = asRecord(obj[key]);
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(rec)) {
    if (typeof v === "string") out[k] = v;
  }
  return out;
}

export function formatHeaderLines(headers?: Record<string, string>): string {
  if (!headers) return "";
  return Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
}

export function parseHeaderLines(raw: string): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const idx = trimmed.indexOf(":");
    if (idx <= 0) continue;
    const k = trimmed.slice(0, idx).trim();
    const v = trimmed.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function parseListItems(raw: string): string[] {
  return raw
    .split(/[,\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 将后端返回的 NotifyChannelInfo 转为表单草稿；所有 secret 字段始终置空，绝不回显或预填。 */
export function channelInfoToDraft(info: NotifyChannelInfo): ChannelDraft {
  const cfg = asRecord(info.config);
  switch (info.kind) {
    case "slack":
      return {
        kind: "slack",
        name: info.name,
        enabled: info.enabled,
        config: { locale: strField(cfg, "locale", info.locale ?? "") },
        secret: { webhookUrl: "" },
      };
    case "telegram":
      return {
        kind: "telegram",
        name: info.name,
        enabled: info.enabled,
        config: {
          chatId: strField(cfg, "chat_id"),
          locale: strField(cfg, "locale", info.locale ?? ""),
        },
        secret: { botToken: "" },
      };
    case "smtp": {
      const tlsRaw = strField(cfg, "tls_mode", "starttls");
      const tlsMode: SmtpTlsMode =
        tlsRaw === "smtps" || tlsRaw === "plain_local_only" ? tlsRaw : "starttls";
      const portRaw = typeof cfg.port === "number" && Number.isFinite(cfg.port) ? cfg.port : 587;
      return {
        kind: "smtp",
        name: info.name,
        enabled: info.enabled,
        config: {
          host: strField(cfg, "host"),
          port: portRaw,
          from: strField(cfg, "from"),
          toText: strArrayField(cfg, "to").join(", "),
          username: strField(cfg, "username"),
          tlsMode,
          locale: strField(cfg, "locale", info.locale ?? ""),
        },
        secret: { password: "" },
      };
    }
    case "webhook":
    default: {
      const headers = Object.keys(strMapField(cfg, "headers")).length > 0
        ? strMapField(cfg, "headers")
        : info.headers;
      return {
        kind: "webhook",
        name: info.name,
        enabled: info.enabled,
        config: {
          url: strField(cfg, "url", info.url ?? ""),
          locale: strField(cfg, "locale", info.locale ?? ""),
          headersText: formatHeaderLines(headers),
          payloadTemplate: strField(cfg, "payload_template", info.payload_template ?? ""),
        },
        secret: { signingSecret: "" },
      };
    }
  }
}

function buildChannelWireConfig(draft: ChannelDraft): Record<string, unknown> {
  switch (draft.kind) {
    case "webhook": {
      const headers = parseHeaderLines(draft.config.headersText);
      const out: Record<string, unknown> = { url: draft.config.url.trim() };
      if (draft.config.locale) out.locale = draft.config.locale;
      if (headers) out.headers = headers;
      if (draft.config.payloadTemplate.trim()) out.payload_template = draft.config.payloadTemplate;
      return out;
    }
    case "slack": {
      const out: Record<string, unknown> = {};
      if (draft.config.locale) out.locale = draft.config.locale;
      return out;
    }
    case "telegram": {
      const out: Record<string, unknown> = { chat_id: draft.config.chatId.trim() };
      if (draft.config.locale) out.locale = draft.config.locale;
      return out;
    }
    case "smtp": {
      const out: Record<string, unknown> = {
        host: draft.config.host.trim(),
        port: draft.config.port,
        from: draft.config.from.trim(),
        to: parseListItems(draft.config.toText),
        tls_mode: draft.config.tlsMode,
      };
      if (draft.config.username.trim()) out.username = draft.config.username.trim();
      if (draft.config.locale) out.locale = draft.config.locale;
      return out;
    }
  }
}

function buildChannelWireSecret(draft: ChannelDraft): Record<string, unknown> | undefined {
  switch (draft.kind) {
    case "webhook":
      return shouldSendSecret(draft.secret.signingSecret)
        ? { signing_secret: draft.secret.signingSecret.trim() }
        : undefined;
    case "slack":
      return shouldSendSecret(draft.secret.webhookUrl)
        ? { webhook_url: draft.secret.webhookUrl.trim() }
        : undefined;
    case "telegram":
      return shouldSendSecret(draft.secret.botToken)
        ? { bot_token: draft.secret.botToken.trim() }
        : undefined;
    case "smtp":
      return shouldSendSecret(draft.secret.password)
        ? { password: draft.secret.password }
        : undefined;
  }
}

export function draftToCreateParams(draft: ChannelDraft): NotifyChannelCreateParams {
  const secret = buildChannelWireSecret(draft);
  return {
    name: draft.name.trim(),
    kind: draft.kind,
    disabled: !draft.enabled,
    config: buildChannelWireConfig(draft),
    ...(secret ? { secret } : {}),
  };
}

export function draftToUpdateParams(id: string, draft: ChannelDraft): NotifyChannelUpdateParams {
  const secret = buildChannelWireSecret(draft);
  return {
    id,
    name: draft.name.trim(),
    state: draft.enabled ? "enabled" : "disabled",
    config: buildChannelWireConfig(draft),
    ...(secret ? { secret } : {}),
  };
}

export function channelTargetSummary(info: NotifyChannelInfo): string {
  const cfg = asRecord(info.config);
  switch (info.kind) {
    case "webhook":
      return strField(cfg, "url", info.url ?? "—");
    case "slack":
      return "Incoming Webhook";
    case "telegram": {
      const chatId = strField(cfg, "chat_id");
      return chatId ? `chat:${chatId}` : "—";
    }
    case "smtp": {
      const host = strField(cfg, "host");
      const port = typeof cfg.port === "number" ? cfg.port : 587;
      const to = strArrayField(cfg, "to");
      return host ? `${host}:${port} (${to.length})` : "—";
    }
    default:
      return "—";
  }
}

export function formatMatchersSummary(matchers: readonly NotifyMatcherSpec[]): string {
  return matchers.map((m) => `${m.name}${m.op}"${m.pattern}"`).join(", ");
}

/** 批量重放/放弃的单批协议上限 */
export const DELIVERY_BATCH_LIMIT = 100;
