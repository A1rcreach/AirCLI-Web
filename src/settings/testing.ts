import type { Catalog, SettingDesc, SettingKey, SettingLock, SettingsSnapshot, SettingValue } from "./catalog";
import { validateSetting } from "./resolve";
import { SettingRejected, type SettingSource } from "./source";

type Row = [key: SettingKey, scope: "account" | "system", kind: SettingDesc["kind"], def: SettingValue, range: { min?: number; max?: number; step?: number; values?: readonly string[]; pattern?: string; maxItems?: number }, category: string, order: number, flags: string, zh: string, en: string, helpZh?: string, helpEn?: string];

// 测试替身：只给测试用，运行时代码不得引用（架构测试检查）。键与 platform.md 第 6.6 节键名表一致。flags：s 安全相关、l 可锁定、f 可设下限、p Public
const ROWS: readonly Row[] = [
  ["ui.theme", "account", "enum", "dark", { values: ["system", "dark", "light", "glass"] }, "appearance", 10, "", "主题", "Theme", "玻璃主题在浏览器不支持背景模糊或系统要求减少透明度时退化为实色。", "Glass falls back to solid surfaces without backdrop blur or with reduced transparency."],
  ["ui.density", "account", "enum", "comfortable", { values: ["comfortable", "compact"] }, "appearance", 20, "", "密度", "Density", "紧凑模式缩小行高与间距，适合长列表。", "Compact reduces row height and spacing for long lists."],
  ["ui.font_scale", "account", "int", 100, { min: 90, max: 125, step: 5 }, "appearance", 30, "", "字号", "Font size", "按比例缩放界面文字，外框尺寸不变。", "Scales text; the frame keeps its size."],
  ["ui.motion", "account", "enum", "system", { values: ["system", "reduce"] }, "appearance", 40, "", "动效", "Motion", "减少动效不影响按住确认的时长。", "Reduced motion does not change hold duration."],
  ["ui.locale", "account", "enum", "auto", { values: ["auto", "zh-CN", "en"] }, "locale", 10, "", "界面语言", "Language", "自动：浏览器语言以 zh 开头用中文。", "Auto: Chinese when the browser language starts with zh."],
  ["ui.time_zone", "account", "enum", "local", { values: ["local", "UTC"] }, "locale", 20, "l", "时区", "Time zone", "审计与日志的时间按这个时区显示。", "Audit and log times use this zone."],
  ["ui.time_format", "account", "enum", "locale", { values: ["locale", "iso"] }, "locale", 30, "l", "时间格式", "Time format", "ISO 便于与日志、CLI 对照。", "ISO lines up with logs and the CLI."],
  ["ui.time_relative", "account", "bool", true, {}, "locale", 40, "", "相对时间", "Relative time", "列表显示“3 分钟前”，悬停显示绝对时间。", "Lists show “3 min ago”; hover for the exact time."],
  ["ui.confirm_method", "account", "enum", "hold", { values: ["hold", "type"] }, "interaction", 5, "sl", "高危操作确认方式", "Risky action confirmation", "按住确认，或输入操作名确认。与减少动效无关。", "Hold to confirm, or type the operation name. Independent of reduced motion."],
  ["ui.shortcuts_go_to", "account", "list", [], { pattern: "[a-z0-9]( [a-z0-9]){0,2}=[a-z][a-z0-9_-]{0,31}", maxItems: 50 }, "interaction", 50, "", "两键跳转快捷键", "Go-to shortcuts", "默认没有。每条是按键序列与目标模块，例如 g s → 服务。", "None by default. Each entry maps a key sequence to a module, e.g. g s → Services."],
  ["ui.confirm_hold_ms", "account", "int", 1200, { min: 800, max: 3000, step: 100 }, "interaction", 10, "slf", "按住确认时长", "Hold-to-confirm duration", "高危操作需要按住的时间。它防误触，不是安全边界。", "How long risky actions must be held. It prevents slips; it is not a security boundary."],
  ["ui.tooltip_delay_ms", "account", "int", 300, { min: 0, max: 1500, step: 100 }, "interaction", 20, "", "提示延迟", "Tooltip delay", "", ""],
  ["ui.toast_duration_ms", "account", "int", 5000, { min: 3000, max: 15000, step: 1000 }, "interaction", 30, "", "提示条停留时长", "Toast duration", "危险类提示条不会自动消失。", "Danger toasts never auto-dismiss."],
  ["ui.sidebar_collapsed", "account", "bool", false, {}, "layout", 10, "", "收起侧栏", "Collapse sidebar", "", ""],
  ["ui.inspector_open", "account", "bool", false, {}, "layout", 20, "", "打开详情面板", "Open inspector", "", ""],
  ["audit.columns", "account", "list", ["time", "account", "entry", "op", "target", "result", "request_id"], { values: ["time", "account", "entry", "op", "target", "result", "request_id"], maxItems: 7 }, "lists", 50, "", "审计表的列", "Audit columns", "", ""],
  ["ui.byte_unit", "account", "enum", "iec", { values: ["iec", "si"] }, "locale", 50, "", "字节单位", "Byte units", "二进制（KiB、MiB）或十进制（kB、MB）单位。", "Binary (KiB, MiB) or decimal (kB, MB) units."],
  ["service.list_width", "account", "int", 360, { min: 280, max: 640, step: 20 }, "layout", 30, "", "服务列表宽度", "Service list width", "服务列表在详情旁的宽度（像素）。", "Width of the service list beside the details, in pixels."],
  ["service.logs_tail", "account", "enum", "500", { values: ["100", "500", "1000", "2000"] }, "lists", 20, "", "日志行数", "Log lines", "日志视图默认显示的行数。", "Lines a log view starts with."],
  ["service.logs_timestamps", "account", "bool", true, {}, "lists", 30, "", "日志时间戳", "Log timestamps", "显示每行日志的时间。", "Show each log line's time."],
  ["service.logs_wrap", "account", "bool", false, {}, "lists", 40, "", "日志折行", "Wrap log lines", "长日志行自动折行。", "Wrap long log lines."],
  ["audit.default_range", "account", "enum", "24h", { values: ["1h", "24h", "7d", "30d"] }, "lists", 60, "", "审计默认范围", "Default audit range", "", ""],
  ["cert.columns", "account", "list", ["name", "kind", "domains", "issuer", "not_after", "source"], { values: ["name", "kind", "domains", "issuer", "not_after", "source"], maxItems: 6 }, "lists", 70, "", "证书表的列", "Certificate columns", "", ""],
  ["identity.columns", "account", "list", ["name", "roles", "host", "totp", "disabled", "locked_until", "created_at"], { values: ["name", "roles", "host", "totp", "disabled", "locked_until", "created_at"], maxItems: 7 }, "lists", 80, "", "账号表的列", "Account columns", "", ""],
  ["gateway.columns", "account", "list", ["name", "domain", "upstream", "cert"], { values: ["name", "domain", "upstream", "cert"], maxItems: 4 }, "lists", 90, "", "站点表的列", "Site columns", "", ""],
  ["plugin.risk_detail", "account", "enum", "full", { values: ["summary", "full"] }, "plugins", 10, "", "低风险权限的说明", "Low-risk permission detail", "高风险权限始终完整展开。", "High-risk permissions are always shown in full."],
  ["plugin.notify_events", "account", "list", ["installed", "updated", "permission_changed", "globally_disabled"], { values: ["installed", "updated", "permission_changed", "globally_disabled"] }, "plugins", 20, "", "插件通知", "Plugin notifications", "新版本新增权限待批准的提示始终发送。", "Pending new-permission notices are always sent."],
  ["identity.oidc.rotation_grace_seconds", "system", "int", 600, { min: 60, max: 86400 }, "security", 10, "s", "签名密钥轮换宽限期（秒）", "Key rotation grace (s)", "", ""],
  ["identity.login.max_failures", "system", "int", 5, { min: 3, max: 20 }, "security", 20, "s", "登录失败锁定次数", "Login failures before lock", "", ""],
  ["identity.login.lock_seconds", "system", "int", 900, { min: 60, max: 86400 }, "security", 30, "s", "锁定时长（秒）", "Lock duration (s)", "", ""],
  ["reconcile.fallback_seconds", "system", "int", 600, { min: 60, max: 86400 }, "operations", 10, "", "调和兜底间隔（秒）", "Reconcile fallback (s)", "", ""],
  ["cert.notice_days", "system", "int", 21, { min: 1, max: 90 }, "operations", 20, "", "证书到期提醒天数", "Certificate notice days", "", ""],
  ["discovery.docker.mode", "system", "enum", "auto", { values: ["auto", "suggest", "off"] }, "operations", 50, "", "Docker 自动发现", "Docker discovery", "未被任何服务认领的 Docker 对象如何处理。", "What happens to a Docker object no service claims."],
  ["discovery.docker.stable_seconds", "system", "int", 60, { min: 0, max: 3600, step: 1 }, "operations", 51, "", "发现稳定窗口", "Discovery stability window", "", ""],
  ["discovery.docker.exclude_names", "system", "list", [], { pattern: "[A-Za-z0-9_.*?\\[\\]-]{1,128}", maxItems: 100 }, "operations", 52, "", "排除的名称", "Names discovery leaves alone", "", ""],
  ["discovery.docker.include_stopped", "system", "bool", true, {}, "operations", 53, "", "登记已停止的对象", "Register stopped objects", "", ""],
  ["discovery.docker.gc_grace_minutes", "system", "int", 60, { min: 1, max: 10080, step: 1 }, "operations", 54, "", "清理宽限期", "Removal grace", "", ""],
  ["discovery.docker.cadence_seconds", "system", "int", 30, { min: 5, max: 3600, step: 1 }, "operations", 55, "", "Docker 发现间隔", "Docker discovery cadence", "", ""],
  ["monitor.collect.default_interval_seconds", "system", "int", 60, { min: 5, max: 3600, step: 5 }, "operations", 60, "", "默认采集间隔", "Default collection interval", "", ""],
  ["monitor.collect.min_interval_seconds", "system", "int", 10, { min: 5, max: 300, step: 5 }, "operations", 61, "", "最快采集间隔", "Fastest collection interval", "", ""],
  ["monitor.collect.retention_days", "system", "int", 7, { min: 1, max: 90, step: 1 }, "operations", 62, "", "指标保留天数", "Metric retention (days)", "", ""],
  ["plugin.allow_forms", "system", "bool", true, {}, "plugins", 10, "sp", "允许插件提交表单", "Allow plugin forms", "", ""],
  ["plugin.allow_popups", "system", "bool", true, {}, "plugins", 20, "sp", "允许插件打开新窗口", "Allow plugin popups", "", ""],
  ["plugin.allow_external_origins", "system", "bool", true, {}, "plugins", 30, "sp", "允许插件访问外部来源", "Allow external origins", "关闭后，插件只能访问本控制台，已批准的外部来源全部失效。", "When off, plugins reach only this console; approved external origins stop working."],
  ["plugin.allow_inspector", "system", "bool", true, {}, "plugins", 40, "sp", "允许插件使用详情面板", "Allow plugin inspector views", "", ""],
  ["plugin.rules", "system", "list", [], { pattern: "(allow|block) (signer:[A-Za-z0-9:_-]{1,128}|[a-z0-9][a-z0-9._-]{0,63}(@[A-Za-z0-9._+-]{1,64})?)", maxItems: 200 }, "plugins", 50, "s", "插件允许 / 封禁规则", "Plugin allow / block rules", "每条 allow 或 block，匹配 signer:<指纹>、<插件 ID> 或 <插件 ID>@<版本>；出现 allow 即为允许清单模式。", "Each rule is allow or block on signer:<fingerprint>, <plugin id> or <id>@<version>; any allow entry switches to allow-list mode."],
];

const CATEGORIES: Catalog["categories"] = {
  appearance: { "zh-CN": "外观", en: "Appearance" },
  locale: { "zh-CN": "语言与时间", en: "Language & time" },
  interaction: { "zh-CN": "确认与交互", en: "Confirmation & interaction" },
  layout: { "zh-CN": "布局", en: "Layout" },
  notifications: { "zh-CN": "通知", en: "Notifications" },
  lists: { "zh-CN": "列表与日志", en: "Lists & logs" },
  plugins: { "zh-CN": "插件", en: "Plugins" },
  security: { "zh-CN": "登录与令牌", en: "Sign-in & tokens" },
  operations: { "zh-CN": "调和、证书提醒与发现", en: "Reconcile, certificate notices and discovery" },
};

export function testCatalog(): Catalog {
  const items = ROWS.map(([key, scope, kind, def, range, category, order, flags, zh, en, helpZh = "", helpEn = ""]): SettingDesc => ({
    key, scope, kind, default: def, ...range, category, order,
    security: flags.includes("s"), lockable: flags.includes("l"), floor: flags.includes("f"), public: flags.includes("p"),
    text: { "zh-CN": { title: zh, help: helpZh }, en: { title: en, help: helpEn } },
  }));
  return { digest: "test-" + items.length, items, categories: CATEGORIES };
}

export interface TestSettingOptions {
  account?: string;
  admin?: boolean;
  locks?: SettingsSnapshot["locks"];
  values?: SettingsSnapshot["values"];
  systemValues?: SettingsSnapshot["systemValues"];
  /** 模拟控制服务未连接 */
  offline?: boolean;
  latencyMs?: number;
}

/** 内存数据源：行为与服务端一致（越界 AIR-INVALID，被锁或低于下限 AIR-DENIED，system 项只有管理员可改）。 */
export function createTestSettingSource(options: TestSettingOptions = {}): SettingSource {
  const catalog = testCatalog();
  const admin = options.admin ?? true;
  let snapshot: SettingsSnapshot = {
    account: options.account ?? "zhu",
    catalogDigest: catalog.digest,
    revision: 1,
    values: { ...options.values },
    locks: { ...options.locks },
    systemValues: { ...options.systemValues },
  };
  const wait = <T,>(value: () => T) =>
    new Promise<T>((resolve, reject) => {
      const run = () => {
        if (options.offline) reject(new SettingRejected("AIR-UNAVAILABLE", "控制服务未连接"));
        else {
          try {
            resolve(value());
          } catch (e) {
            reject(e);
          }
        }
      };
      if (options.latencyMs) setTimeout(run, options.latencyMs);
      else queueMicrotask(run);
    });
  const descOf = (key: SettingKey) => {
    const d = catalog.items.find((i) => i.key === key);
    if (!d) throw new SettingRejected("AIR-INVALID", `未知配置项 ${key}`);
    return d;
  };
  const visible = (): SettingsSnapshot => ({
    ...snapshot,
    systemValues: Object.fromEntries(Object.entries(snapshot.systemValues).filter(([k]) => admin || descOf(k as SettingKey).public)),
  });
  const write = (key: SettingKey, value: SettingValue, scope: "account" | "system") => {
    const d = descOf(key);
    if (d.scope !== scope) throw new SettingRejected("AIR-INVALID", `${key} 不是 ${scope} 项`);
    if (scope === "system" && !admin) throw new SettingRejected("AIR-DENIED", "需要权限 setting.system.set");
    const problem = validateSetting(d, value, snapshot.locks[key]);
    if (problem === "locked" || problem === "floor") throw new SettingRejected("AIR-DENIED", `${key} 受管理员锁定约束`);
    if (problem) throw new SettingRejected("AIR-INVALID", `${key} 取值不合法`);
    const field = scope === "account" ? "values" : "systemValues";
    snapshot = { ...snapshot, revision: snapshot.revision + 1, [field]: { ...snapshot[field], [key]: value } };
    return visible();
  };
  return {
    catalog: (digest) => wait(() => (digest === catalog.digest ? { unchanged: true as const, digest } : { unchanged: false as const, catalog })),
    show: () => wait(visible),
    set: (key, value) => wait(() => write(key, value, "account")),
    setSystem: (key, value) => wait(() => write(key, value, "system")),
    reset: (keys) =>
      wait(() => {
        const drop = new Set<string>(keys.length ? keys : Object.keys(snapshot.values));
        const values = Object.fromEntries(Object.entries(snapshot.values).filter(([k]) => !drop.has(k)));
        snapshot = { ...snapshot, revision: snapshot.revision + 1, values };
        return visible();
      }),
    setLock: (key, limit) =>
      wait(() => {
        if (!admin) throw new SettingRejected("AIR-DENIED", "需要权限 setting.lock.set");
        const p: SettingLock = { ...limit, updatedBy: snapshot.account, updatedAt: Math.floor(Date.now() / 1000) };
        snapshot = { ...snapshot, locks: { ...snapshot.locks, [key]: p } };
        return visible();
      }),
    clearLock: (key) =>
      wait(() => {
        const locks = Object.fromEntries(Object.entries(snapshot.locks).filter(([k]) => k !== key));
        snapshot = { ...snapshot, locks };
        return visible();
      }),
  };
}
