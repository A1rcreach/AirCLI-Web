import type {
  NotifyChannelCreateParams,
  NotifyChannelInfo,
  NotifyChannelUpdateParams,
  NotifyDeliveryBatchOutcome,
  NotifyMatcherSpec,
} from "../../contract/contract";
import { isChannelKind, type ChannelKind } from "../../primitive/status";
import { shouldSendSecret } from "../../components/composite/write-only-secret";
import { includesLiteral } from "../../primitive/includes-literal";

export const SMTP_TLS_MODES = ["starttls", "smtps", "plain_local_only"] as const;
export type SmtpTlsMode = (typeof SMTP_TLS_MODES)[number];

export function isSmtpTlsMode(value: unknown): value is SmtpTlsMode {
  return includesLiteral(SMTP_TLS_MODES, value);
}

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
  readonly portText: string;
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
        config: { host: "", portText: "587", from: "", toText: "", username: "", tlsMode: "starttls", locale: "" },
        secret: { password: "" },
      };
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unsupported channel kind: ${String(_exhaustive)}`);
    }
  }
}

function requireRecord(value: unknown, context: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`Expected object for ${context}`);
  }
  return value as Record<string, unknown>;
}

function strField(obj: Record<string, unknown>, key: string): string {
  const v = obj[key];
  return typeof v === "string" ? v : "";
}

function strArrayField(obj: Record<string, unknown>, key: string): string[] {
  const v = obj[key];
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

function strMapField(obj: Record<string, unknown>, key: string): Record<string, string> {
  const v = obj[key];
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
    if (typeof val === "string") out[k] = val;
  }
  return out;
}

export function formatHeaderLines(headers?: Record<string, string>): string {
  if (!headers) return "";
  return Object.entries(headers)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;
// eslint-disable-next-line no-control-regex
const CRLF_OR_NUL_RE = /[\r\n\u0000]/;
const TELEGRAM_BOT_TOKEN_RE = /^[0-9A-Za-z:_-]+$/;
const STRICT_INT_RE = /^-?\d+$/;
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(["localhost", "127.0.0.1", "::1"]);

export function hasControlChars(s: string): boolean {
  return CONTROL_CHAR_RE.test(s);
}

export function hasCrlfOrNul(s: string): boolean {
  return CRLF_OR_NUL_RE.test(s);
}

export function parseStrictInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!STRICT_INT_RE.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) ? n : null;
}

export type NameValidationCode = "length" | "control";

/** 与后端 ValidateChannelName 对齐：1..64 字符且不含控制字符（渠道 / 路由 / 抑制规则共用）。 */
export function validateEntityName(raw: string): NameValidationCode | null {
  const name = raw.trim();
  if (name.length === 0 || name.length > 64) return "length";
  if (hasControlChars(name)) return "control";
  return null;
}

export type HeaderParseError =
  | { readonly code: "missing_colon"; readonly line: number }
  | { readonly code: "invalid_name"; readonly line: number }
  | { readonly code: "invalid_value"; readonly line: number }
  | { readonly code: "too_many" };

export type ParseHeadersResult =
  | { readonly ok: true; readonly headers?: Record<string, string> }
  | { readonly ok: false; readonly error: HeaderParseError };

/** 严格解析自定义请求头：禁止静默丢弃无冒号行，校验数量 ≤ 16 及键/值合法性。 */
export function parseHeaderLines(raw: string): ParseHeadersResult {
  const out: Record<string, string> = {};
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const lineRaw = lines[i] ?? "";
    if (!lineRaw.trim()) continue;
    const idx = lineRaw.indexOf(":");
    if (idx <= 0) {
      return { ok: false, error: { code: "missing_colon", line: i + 1 } };
    }
    const k = lineRaw.slice(0, idx).trim();
    const v = lineRaw.slice(idx + 1).trim();
    if (!k || k.length > 64 || /\s/.test(k) || hasControlChars(k)) {
      return { ok: false, error: { code: "invalid_name", line: i + 1 } };
    }
    if (hasCrlfOrNul(v)) {
      return { ok: false, error: { code: "invalid_value", line: i + 1 } };
    }
    out[k] = v;
  }
  const keys = Object.keys(out);
  if (keys.length > 16) {
    return { ok: false, error: { code: "too_many" } };
  }
  return { ok: true, headers: keys.length > 0 ? out : undefined };
}

export function parseListItems(raw: string): string[] {
  return raw
    .split(/[,\r\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** 校验 HTTPS URL（Webhook 额外禁止 userinfo 与含 % 的非法主机名）。 */
export function validateHttpsUrl(
  raw: string,
  options: { readonly forbidUserinfo?: boolean } = {},
): "https_required" | "userinfo" | "invalid_host" | null {
  const trimmed = raw.trim();
  if (!trimmed) return "https_required";
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "https_required";
  }
  if (parsed.protocol !== "https:") return "https_required";
  if (options.forbidUserinfo && (parsed.username !== "" || parsed.password !== "")) {
    return "userinfo";
  }
  if (!parsed.hostname || parsed.hostname.includes("%")) {
    return "invalid_host";
  }
  return null;
}

export interface ChannelValidationErrors {
  readonly name?: NameValidationCode;
  readonly webhookUrl?: "https_required" | "userinfo" | "invalid_host";
  readonly webhookHeaders?: HeaderParseError;
  readonly webhookTemplate?: "too_large";
  readonly slackWebhook?: "required" | "https_required";
  readonly telegramChatId?: "required" | "invalid";
  readonly telegramToken?: "required" | "invalid";
  readonly smtpHost?: "required" | "invalid";
  readonly smtpPort?: "range";
  readonly smtpFrom?: "invalid";
  readonly smtpTo?: "count" | "invalid";
  readonly smtpUsername?: "invalid";
  readonly smtpTlsMode?: "plain_loopback";
}

export function hasChannelValidationErrors(errors: ChannelValidationErrors): boolean {
  return Object.keys(errors).length > 0;
}

/** 与后端 alert.go 完全对齐的渠道草稿前置校验。 */
export function validateChannelDraft(draft: ChannelDraft, mode: "create" | "edit"): ChannelValidationErrors {
  const errors: Record<string, unknown> = {};
  const nameErr = validateEntityName(draft.name);
  if (nameErr) errors.name = nameErr;

  switch (draft.kind) {
    case "webhook": {
      const urlErr = validateHttpsUrl(draft.config.url, { forbidUserinfo: true });
      if (urlErr) errors.webhookUrl = urlErr;
      const hdr = parseHeaderLines(draft.config.headersText);
      if (!hdr.ok) errors.webhookHeaders = hdr.error;
      if (draft.config.payloadTemplate) {
        const bytes = new TextEncoder().encode(draft.config.payloadTemplate).length;
        if (bytes > 8192) errors.webhookTemplate = "too_large";
      }
      break;
    }
    case "slack": {
      const raw = draft.secret.webhookUrl.trim();
      if (mode === "create" && !raw) {
        errors.slackWebhook = "required";
      } else if (raw) {
        const urlErr = validateHttpsUrl(raw);
        if (urlErr) errors.slackWebhook = "https_required";
      }
      break;
    }
    case "telegram": {
      const chatId = draft.config.chatId.trim();
      if (!chatId) {
        errors.telegramChatId = "required";
      } else if (hasCrlfOrNul(chatId)) {
        errors.telegramChatId = "invalid";
      }
      const token = draft.secret.botToken.trim();
      if (mode === "create" && !token) {
        errors.telegramToken = "required";
      } else if (token && !TELEGRAM_BOT_TOKEN_RE.test(token)) {
        errors.telegramToken = "invalid";
      }
      break;
    }
    case "smtp": {
      const host = draft.config.host.trim();
      if (!host) {
        errors.smtpHost = "required";
      } else if (hasCrlfOrNul(host)) {
        errors.smtpHost = "invalid";
      }
      const port = parseStrictInt(draft.config.portText);
      if (port === null || port < 1 || port > 65535) {
        errors.smtpPort = "range";
      }
      const from = draft.config.from.trim();
      if (!from || !from.includes("@") || hasCrlfOrNul(from)) {
        errors.smtpFrom = "invalid";
      }
      const to = parseListItems(draft.config.toText);
      if (to.length < 1 || to.length > 50) {
        errors.smtpTo = "count";
      } else if (to.some((addr) => !addr.includes("@") || hasCrlfOrNul(addr))) {
        errors.smtpTo = "invalid";
      }
      if (hasCrlfOrNul(draft.config.username)) {
        errors.smtpUsername = "invalid";
      }
      if (draft.config.tlsMode === "plain_local_only" && host && !LOOPBACK_HOSTS.has(host.toLowerCase())) {
        errors.smtpTlsMode = "plain_loopback";
      }
      break;
    }
    default: {
      const _exhaustive: never = draft;
      throw new Error(`Unsupported channel draft: ${String(_exhaustive)}`);
    }
  }

  return errors as ChannelValidationErrors;
}

/** 将后端返回的 NotifyChannelInfo 转为表单草稿；严禁旧顶层字段回退或静默默认值，所有 secret 始终置空。 */
export function channelInfoToDraft(info: NotifyChannelInfo): ChannelDraft {
  if (!isChannelKind(info.kind)) {
    throw new Error(`Unknown channel kind: ${info.kind}`);
  }
  const cfg = requireRecord(info.config, `channel(${info.id}).config`);
  const kind: ChannelKind = info.kind;

  switch (kind) {
    case "slack":
      return {
        kind: "slack",
        name: info.name,
        enabled: info.enabled,
        config: { locale: strField(cfg, "locale") },
        secret: { webhookUrl: "" },
      };
    case "telegram":
      return {
        kind: "telegram",
        name: info.name,
        enabled: info.enabled,
        config: {
          chatId: strField(cfg, "chat_id"),
          locale: strField(cfg, "locale"),
        },
        secret: { botToken: "" },
      };
    case "smtp": {
      if (!isSmtpTlsMode(cfg.tls_mode)) {
        throw new Error(`Invalid smtp tls_mode for channel ${info.id}: ${String(cfg.tls_mode)}`);
      }
      if (typeof cfg.port !== "number" || !Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) {
        throw new Error(`Invalid smtp port for channel ${info.id}: ${String(cfg.port)}`);
      }
      return {
        kind: "smtp",
        name: info.name,
        enabled: info.enabled,
        config: {
          host: strField(cfg, "host"),
          portText: String(cfg.port),
          from: strField(cfg, "from"),
          toText: strArrayField(cfg, "to").join(", "),
          username: strField(cfg, "username"),
          tlsMode: cfg.tls_mode,
          locale: strField(cfg, "locale"),
        },
        secret: { password: "" },
      };
    }
    case "webhook": {
      const headers = strMapField(cfg, "headers");
      return {
        kind: "webhook",
        name: info.name,
        enabled: info.enabled,
        config: {
          url: strField(cfg, "url"),
          locale: strField(cfg, "locale"),
          headersText: formatHeaderLines(Object.keys(headers).length > 0 ? headers : undefined),
          payloadTemplate: strField(cfg, "payload_template"),
        },
        secret: { signingSecret: "" },
      };
    }
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unhandled channel kind: ${String(_exhaustive)}`);
    }
  }
}

function buildChannelWireConfig(draft: ChannelDraft): Record<string, unknown> {
  switch (draft.kind) {
    case "webhook": {
      const parsed = parseHeaderLines(draft.config.headersText);
      if (!parsed.ok) {
        throw new Error(`Invalid webhook headers: ${parsed.error.code}`);
      }
      const out: Record<string, unknown> = { url: draft.config.url.trim() };
      if (draft.config.locale) out.locale = draft.config.locale;
      if (parsed.headers) out.headers = parsed.headers;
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
      const port = parseStrictInt(draft.config.portText);
      if (port === null || port < 1 || port > 65535) {
        throw new Error(`Invalid smtp port: ${draft.config.portText}`);
      }
      const out: Record<string, unknown> = {
        host: draft.config.host.trim(),
        port,
        from: draft.config.from.trim(),
        to: parseListItems(draft.config.toText),
        tls_mode: draft.config.tlsMode,
      };
      if (draft.config.username.trim()) out.username = draft.config.username.trim();
      if (draft.config.locale) out.locale = draft.config.locale;
      return out;
    }
    default: {
      const _exhaustive: never = draft;
      throw new Error(`Unhandled channel draft: ${String(_exhaustive)}`);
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
    default: {
      const _exhaustive: never = draft;
      throw new Error(`Unhandled channel draft: ${String(_exhaustive)}`);
    }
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
  if (!isChannelKind(info.kind)) {
    throw new Error(`Unknown channel kind: ${info.kind}`);
  }
  const cfg = requireRecord(info.config, `channel(${info.id}).config`);
  const kind: ChannelKind = info.kind;

  switch (kind) {
    case "webhook":
      return strField(cfg, "url") || "—";
    case "slack":
      return "Incoming Webhook";
    case "telegram": {
      const chatId = strField(cfg, "chat_id");
      return chatId ? `chat:${chatId}` : "—";
    }
    case "smtp": {
      const host = strField(cfg, "host");
      const port = typeof cfg.port === "number" && Number.isInteger(cfg.port) ? cfg.port : null;
      const to = strArrayField(cfg, "to");
      if (!host) return "—";
      return port !== null ? `${host}:${port} (${to.length})` : `${host} (${to.length})`;
    }
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unhandled channel kind: ${String(_exhaustive)}`);
    }
  }
}

export interface BatchOutcomeSummary {
  readonly succeeded: number;
  readonly skipped: number;
  readonly reasons: readonly string[];
}

/** 统计批量重放 / 放弃响应中的真实执行数与跳过原因。 */
export function summarizeBatchOutcomes(
  outcomes: readonly NotifyDeliveryBatchOutcome[],
  successStatus: "replayed" | "discarded",
): BatchOutcomeSummary {
  let succeeded = 0;
  let skipped = 0;
  const reasonSet = new Set<string>();
  for (const item of outcomes) {
    if (item.status === successStatus) {
      succeeded++;
    } else {
      skipped++;
      if (item.reason?.trim()) reasonSet.add(item.reason.trim());
    }
  }
  return { succeeded, skipped, reasons: [...reasonSet] };
}

export function formatMatchersSummary(matchers: readonly NotifyMatcherSpec[]): string {
  return matchers.map((m) => `${m.name}${m.op}"${m.pattern}"`).join(", ");
}

/** 批量重放/放弃的单批协议上限 */
export const DELIVERY_BATCH_LIMIT = 100;
