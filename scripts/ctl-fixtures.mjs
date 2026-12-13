/**
 * 截图用的 CTL 夹具（测试替身，只给 scripts/ 用；生产代码里没有假实现）。
 * 用 Playwright 的 route 拦截 /api/op/*，按 op 返回契约形状的数据；setting.set 会改动内存里的值。
 */
const allow = (effect = "read", confirm = "none") => ({ allow: true, effect, confirm });
const deny = (reason_code, effect = "read") => ({ allow: false, reason_code, effect, confirm: "none" });

const text = (zh, en, values) => ({ "zh-CN": { title: zh, help: "", values: values?.zh }, en: { title: en, help: "", values: values?.en } });
const CATALOG = {
  digest: "shots-1",
  unchanged: false,
  categories: { appearance: { "zh-CN": "外观", en: "Appearance" }, interaction: { "zh-CN": "确认与交互", en: "Confirmation & interaction" }, plugins: { "zh-CN": "插件", en: "Plugins" } },
  items: [
    { key: "ui.theme", scope: "user", kind: "enum", default: "dark", values: ["dark", "light", "glass"], category: "appearance", order: 10, security: false, lockable: false, floor: false, public: false, text: text("主题", "Theme", { zh: { dark: "深色", light: "浅色", glass: "玻璃" }, en: { dark: "Dark", light: "Light", glass: "Glass" } }) },
    { key: "ui.density", scope: "user", kind: "enum", default: "comfortable", values: ["comfortable", "compact"], category: "appearance", order: 20, security: false, lockable: false, floor: false, public: false, text: text("密度", "Density", { zh: { comfortable: "舒适", compact: "紧凑" }, en: { comfortable: "Comfortable", compact: "Compact" } }) },
    { key: "ui.confirm_method", scope: "user", kind: "enum", default: "hold", values: ["hold", "type"], category: "interaction", order: 5, security: true, lockable: true, floor: false, public: false, text: text("高危操作确认方式", "Risky action confirmation", { zh: { hold: "按住确认", type: "输入操作名" }, en: { hold: "Hold", type: "Type name" } }) },
    { key: "ui.confirm_hold_ms", scope: "user", kind: "int", default: 1200, min: 800, max: 3000, step: 100, category: "interaction", order: 10, security: true, lockable: true, floor: true, public: false, text: text("按住确认时长", "Hold-to-confirm duration") },
    { key: "ui.shortcuts_go_to", scope: "user", kind: "list", default: [], max_items: 50, category: "interaction", order: 50, security: false, lockable: false, floor: false, public: false, text: text("两键跳转快捷键", "Go-to shortcuts") },
    { key: "plugin.allow_forms", scope: "system", kind: "bool", default: true, category: "plugins", order: 10, security: true, lockable: false, floor: false, public: true, text: text("允许插件提交表单", "Allow plugin forms") },
  ],
};

// 前端提示登记过的其余键（开发构建会校验提示的键都在目录里），只给最小描述
const MINOR = [
  ["ui.tooltip_delay_ms", "user", "int", 300, "interaction", { min: 0, max: 1500, step: 100 }],
  ["ui.toast_duration_ms", "user", "int", 5000, "interaction", { min: 3000, max: 15000, step: 1000 }],
  ["ui.font_scale", "user", "int", 100, "appearance", { min: 90, max: 125, step: 5 }],
  ["service.list_width", "user", "int", 360, "appearance", { min: 280, max: 560, step: 20 }],
  ["plugin.allow_popups", "system", "bool", true, "plugins", {}],
  ["plugin.allow_external_origins", "system", "bool", true, "plugins", {}],
  ["plugin.allow_inspector", "system", "bool", true, "plugins", {}],
  ["plugin.rules", "system", "list", [], "plugins", { max_items: 200 }],
  ["plugin.risk_detail", "user", "enum", "summary", "plugins", { values: ["summary", "full"] }],
  ["plugin.notify_events", "user", "list", [], "plugins", { values: ["installed", "updated"] }],
];
CATALOG.items.push(...MINOR.map(([key, scope, kind, def, category, range], i) => ({ key, scope, kind, default: def, ...range, category, order: 100 + i, security: false, lockable: false, floor: false, public: false, text: text(key, key) })));

export function createCtlFixtures({ theme = "dark" } = {}) {
  const values = { "ui.theme": theme, "ui.shortcuts_go_to": ["g s=services", "g n=notifications"] };
  let revision = 1;
  let unreadIds = new Set([1, 2, 3]);
  const notes = [
    { id: 1, topic: "cert.expiry", severity: "warn", subject: "aircreach.dev", title: "证书 aircreach.dev 将在 9 天后到期", body: "自动续期失败两次：ACME 账户限流。", count: 2 },
    { id: 2, topic: "service.failed", severity: "error", subject: "nginx.service", title: "nginx.service 异常退出", body: "退出码 1，已按策略重启 3 次。", count: 3 },
    { id: 3, topic: "policy.factory", severity: "info", subject: "member", title: "默认角色 member 有新的出厂模板", body: "", count: 1 },
    { id: 4, topic: "backup.done", severity: "info", subject: "nightly", title: "夜间备份完成", body: "", count: 1 },
  ];
  const handlers = {
    "policy.capabilities": () => ({
      authz_revision: 42,
      subject: { account: "zhu", roles: ["member", "ops"] },
      web_read_only: false,
      ops: {
        "system.status": allow(), "service.list": allow(), "gateway.status": allow(), "cert.list": allow(),
        "identity.account.list": deny("class-admin-only"), "audit.authz.list": deny("no-role"),
        "notify.list": allow(), "notify.read": allow("write"), "notify.read_all": allow("write"),
        "monitor.items": allow(), "plugin.list": allow(), "system.config.show": allow(),
        "policy.factory.show": allow(), "policy.factory.dismiss": allow("write"),
        "setting.system.set": deny("class-admin-only", "write"),
      },
    }),
    "policy.explain": (p) => ({ allow: false, rule: "class admin-only", reason: p.op + " 属于 admin-only 类，只有 admin 角色可以执行", reason_code: "class-admin-only", roles: ["member", "ops"] }),
    "policy.factory.show": () => ({ pending: { role: "member", from_digest: "3f9a1c0e7b2d44aa", to_digest: "8c21de9f0a6b13ce", published_at: "2026-12-13T08:00:00Z" } }),
    "setting.catalog": (p) => (p.digest === CATALOG.digest ? { digest: CATALOG.digest, unchanged: true } : CATALOG),
    "setting.show": () => ({ account: "zhu", catalog_digest: CATALOG.digest, revision, values, policies: {}, system_effective: { "plugin.allow_forms": true } }),
    "setting.set": (p) => {
      values[p.key] = p.value;
      revision++;
      return { revision };
    },
    "notify.count": () => ({ total: notes.length, unread: unreadIds.size }),
    "notify.list": () => ({ notifications: notes.map((n, i) => ({ ...n, last_at: 1765630000 - i * 5400, read: !unreadIds.has(n.id) })) }),
    "notify.read": (p) => ((unreadIds = new Set([...unreadIds].filter((id) => !p.ids.includes(id)))), { changed: 1 }),
    "notify.read_all": () => ((unreadIds = new Set()), { changed: 1 }),
    "plugin.list": () => ({ plugins: [] }),
  };
  return async (route) => {
    const req = route.request();
    const op = new URL(req.url()).pathname.split("/").pop();
    const params = JSON.parse(req.postData() || "{}");
    const h = handlers[op];
    if (!h) return route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { message: "denied " + op, code: "AIR-DENIED" } }) });
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: h(params), authz_revision: 42 }) });
  };
}
