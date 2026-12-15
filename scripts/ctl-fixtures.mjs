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

// 审计夹具：确定性生成的决定链（意图 + 结果按请求配对，哈希首尾相接），以及执行审计
const AUDIT = (() => {
  const hex = (n) => Array.from({ length: 64 }, (_, i) => "0123456789abcdef"[(n * 7 + i * 13 + ((n * i) % 11)) % 16]).join("");
  const plan = [
    ["zhu", "web", "service.restart", "allow", "ok"], ["li", "cli-remote", "identity.account.delete", "deny", ""], ["zhu", "web", "cert.acme", "allow", "ok"],
    ["ops-bot", "oidc", "service.list", "allow", "ok"], ["wang", "web:plugin:grafana", "monitor.items", "allow", "ok"], ["zhu", "cli", "policy.role.edit", "allow", "dry-run"],
    ["zhu", "cli", "policy.role.edit", "allow", "ok"], ["li", "web", "service.stop", "deny", ""], ["", "", "cert.renew", "allow", "ok"], ["wang", "web", "gateway.site.set", "allow", "AIR-CONFLICT"],
  ];
  const authz = [];
  const exec = [];
  let seq = 0;
  let prev = "";
  let eseq = 0;
  for (let i = 0; i < 36; i++) {
    const [user, via, op, decision, outcome] = plan[i % plan.length];
    const ts = 1765600000 + i * 1370;
    const rid = "req-" + (4100 + i).toString(16);
    const roles = user === "zhu" ? ["role:admin"] : user ? ["role:member`3"] : [];
    const push = (r) => {
      seq += 1;
      const hash = hex(seq);
      authz.push({ seq, ts, request_id: rid, user, via, op, request_sha256: hex(seq + 500), rule: "", reason: "", reason_code: "", roles: [], authz_revision: 0, outcome: "", code: "", exec_seq: 0, decision: "", ...r, prev_hash: prev, hash });
      prev = hash;
    };
    const denied = decision === "deny";
    push({ phase: "intent", decision, rule: denied ? "" : user === "zhu" ? "admin" : "role:member`3", reason: denied ? "no role grants " + op : "granted", reason_code: denied ? "no-role" : user === "zhu" ? "admin" : "role", roles, authz_revision: 42 });
    if (denied) continue;
    const ok = outcome === "ok" || outcome === "dry-run";
    let execSeq = 0;
    if (ok && /restart|stop|edit|acme|renew|set/.test(op) && outcome !== "dry-run") {
      eseq += 1;
      execSeq = eseq;
      exec.push({ seq: eseq, ts: ts + 1, uid: 0, pid: 2100 + eseq, user: user || "system:cert-renew", op: "plan.apply", request_sha256: hex(eseq + 900), decision: "allow", rule: "ctl-link", reason: "", outcome: "ok", code: "", op_id: "op-" + (9000 + eseq), request_id: rid, phase: "result", prev_hash: exec.length ? exec.at(-1).hash : "", hash: hex(eseq + 2000) });
    }
    push({ phase: "result", outcome: ok ? outcome : "error", code: ok ? "" : outcome, exec_seq: execSeq });
  }
  return { authz, exec };
})();

// 证书夹具：到期时间相对“现在”，各档都有
const FP = (s) => Array.from({ length: 64 }, (_, i) => "0123456789abcdef"[(s.charCodeAt(i % s.length) * 11 + i * 3) % 16]).join("");
const LINK_CA_PEM = "-----BEGIN CERTIFICATE-----\nMIIBkTCCATegAwIBAgIBATAKBggqhkjOPQQDAjAaMRgwFgYDVQQDEw9haXJjdGwgbGlu\nayBDQTAeFw0yNjEyMDEwMDAwMDBaFw0zNjEyMDEwMDAwMDBa\n-----END CERTIFICATE-----";
const LINK_CERTS = (() => {
  const now = Math.floor(Date.now() / 1000);
  const day = 86400;
  const leaf = (n) => "-----BEGIN CERTIFICATE-----\nMIIBfzCCASWgAwIBAgIIc3RsaW5r" + "QUJDREVGR0hJSktMTU5PUFFSU1RVVldY".slice(0, 8 + n) + "\n-----END CERTIFICATE-----\n" + LINK_CA_PEM;
  const mk = (generation, serial, issued, revoked) => ({ link: "ctl", generation, serial, not_after: now + (issued + 90) * day, ...(revoked ? { revoked_at: now + revoked * day } : {}), fingerprint: FP("ctl" + serial), certificate: leaf(generation) });
  return [mk(1, "51c0e2a9f7d34b18", -200, -110), mk(2, "7e94b0c3a1d25f66", -110, -40), mk(3, "a3f81d06c2e9b745", -40, 0)];
})();

const GATEWAY_SITES = [
  { name: "aircreach", hosts: ["aircreach.dev", "www.aircreach.dev"], cert: "aircreach.dev", routes: [{ path: "/", upstream: "console" }, { path: "/grafana", upstream: "127.0.0.1:3000" }] },
  { name: "api", hosts: ["api.aircreach.dev"], cert: "api", routes: [{ path: "/", upstream: "unix:/run/api/api.sock" }] },
  { name: "shop-draft", hosts: ["shop.aircreach.dev"], cert: "", routes: [{ path: "/", upstream: "127.0.0.1:8080" }] },
];

const CERTS = (() => {
  const now = Math.floor(Date.now() / 1000);
  const day = 86400;
  const pem = (n) => Array.from({ length: n }, (_, i) => "-----BEGIN CERTIFICATE-----\nMIIF" + "QzCCBCugAwIBAgISA".repeat(3) + i + "\n" + "kZ2Vyc2lnbjEwMC4GA1UECxMn".repeat(2) + "\n-----END CERTIFICATE-----").join("\n");
  const fp = (s) => Array.from({ length: 64 }, (_, i) => "0123456789abcdef"[(s.charCodeAt(i % s.length) * 7 + i * 5) % 16]).join("");
  const mk = (name, domains, days, source = "acme", issuer = "Let's Encrypt R11") => ({ name, source, domains, issuer, not_before: now + (days - 90) * day, not_after: now + days * day, fingerprint: fp(name) });
  return [
    mk("aircreach.dev", ["aircreach.dev", "www.aircreach.dev"], 9),
    mk("api", ["api.aircreach.dev"], 4),
    mk("grafana", ["grafana.aircreach.dev"], 23),
    mk("status", ["status.aircreach.dev"], 51),
    mk("docs", ["docs.aircreach.dev", "help.aircreach.dev", "kb.aircreach.dev", "faq.aircreach.dev"], 77),
    mk("intranet", ["intranet.corp.lan"], 310, "import", "AirCreach Internal CA"),
    mk("legacy", ["old.aircreach.dev"], -3),
  ].map((c) => ({ ...c, chain: pem(c.source === "import" ? 3 : 2) }));
})();

// 身份夹具：账号、角色版本（user 有出厂模板）、OIDC 客户端与签名密钥、远程 CLI 证书
const IDENTITY = (() => {
  const now = Math.floor(Date.now() / 1000);
  const day = 86400;
  const r = (ops, names = [], kinds = [], plain_only = false) => ({ ops, selector: { names, kinds, plain_only } });
  const factory = [r(["service.status", "service.logs", "service.list"]), r(["notify.list", "notify.read"]), r(["cert.list"])];
  const v = (role, version, rules, source, digest, factory_digest, created_by, ago) => ({ role, version, rules, digest, source, factory_digest, created_by, created_at: now - ago * day });
  const versions = {
    user: [
      v("user", 1, factory, "factory", "3f9a1c0e7b2d44aa91c2", "3f9a1c0e7b2d44aa91c2", "airctl", 120),
      v("user", 2, [...factory, r(["service.restart"], ["web", "api"])], "edit", "a1b2c3d4e5f60718293a", "3f9a1c0e7b2d44aa91c2", "zhu", 64),
      v("user", 3, [...factory, r(["service.restart", "service.start", "service.stop"], ["web", "api"]), r(["gateway.status"])], "edit", "c0ffee11223344556677", "3f9a1c0e7b2d44aa91c2", "zhu", 21),
      v("user", 4, [factory[0], factory[2], r(["service.restart", "service.start", "service.stop"], ["web", "api"]), r(["gateway.status"])], "edit", "8c21de9f0a6b13ce77aa", "3f9a1c0e7b2d44aa91c2", "li", 3),
    ],
    deployer: [
      v("deployer", 1, [r(["service.*"], [], ["docker"])], "edit", "d1d1d1d1d1d1d1d1d1d1", "", "zhu", 40),
      v("deployer", 2, [r(["service.*"], [], ["docker", "systemd"], true), r(["audit.exec.list"])], "edit", "d2d2d2d2d2d2d2d2d2d2", "", "zhu", 9),
    ],
    viewer: [v("viewer", 1, [r(["service.status", "service.logs"]), r(["monitor.findings"])], "edit", "e1e1e1e1e1e1e1e1e1e1", "", "zhu", 30)],
  };
  return {
    accounts: [
      { name: "zhu", roles: ["admin"], host: "zhu", host_uid: 1000, disabled: false, password: true, totp: true, note: "所有者", created_at: now - 200 * day },
      { name: "li", roles: ["user", "deployer"], host: "li", host_uid: 1001, disabled: false, password: true, totp: true, note: "运维", created_at: now - 90 * day },
      { name: "wang", roles: ["user"], disabled: false, password: true, totp: false, locked_until: now + 600, created_at: now - 60 * day },
      { name: "ci-bot", roles: ["deployer"], host: "deploy", host_uid: 998, disabled: false, password: true, totp: false, note: "CI 部署", created_at: now - 45 * day },
      { name: "chen", roles: ["viewer"], disabled: false, password: false, totp: false, note: "新同事", created_at: now - 2 * day },
      { name: "old-intern", roles: ["user"], disabled: true, password: true, totp: false, created_at: now - 300 * day },
    ],
    roles: [
      { name: "admin", builtin: true, note: "全部权限，锁定", version: 0, created_by: "", created_at: now - 200 * day },
      { name: "user", builtin: true, note: "默认角色", version: 4, created_by: "airctl", created_at: now - 200 * day },
      { name: "deployer", builtin: false, note: "容器与单元部署", version: 2, created_by: "zhu", created_at: now - 40 * day },
      { name: "viewer", builtin: false, note: "只读查看", version: 1, created_by: "zhu", created_at: now - 30 * day },
    ],
    versions,
    clients: [
      { id: "grafana", sign_alg: "EdDSA", public: false, redirect_uris: ["https://grafana.aircreach.dev/login/generic_oauth"], note: "监控面板", created_by: "zhu", created_at: now - 50 * day },
      { id: "wiki", sign_alg: "ES256", public: true, redirect_uris: ["https://docs.aircreach.dev/auth/callback", "http://127.0.0.1:8080/callback"], created_by: "zhu", created_at: now - 20 * day },
      { id: "backup-agent", sign_alg: "EdDSA", public: false, account: "ci-bot", note: "client_credentials", created_by: "li", created_at: now - 7 * day },
    ],
    keys: [
      { id: "ed-2026-12-01", alg: "EdDSA", current: true, created_at: now - 14 * day },
      { id: "ed-2026-09-02", alg: "EdDSA", current: false, created_at: now - 104 * day, retire_at: now + 2 * day },
      { id: "es-2026-10-10", alg: "ES256", current: true, created_at: now - 66 * day },
      { id: "rs-2026-08-01", alg: "RS256", current: true, created_at: now - 136 * day },
    ],
    remote: [
      { link: "remote/zhu-laptop", fingerprint: FP("zhu-laptop"), generation: 3, serial: "4f1a9c02be77d310", not_after: now + 80 * day, certificate: "-----BEGIN CERTIFICATE-----\nMIIBxzCCAW2gAwIBAgIIT xqcAr533EDAKBggqhkjOPQQDAjAa\n-----END CERTIFICATE-----" },
      { link: "remote/li-desktop", fingerprint: FP("li-desktop"), generation: 1, serial: "9be0c11d55a2e004", not_after: now + 12 * day, certificate: "-----BEGIN CERTIFICATE-----\nMIIBxjCCAWygAwIBAgIIm+DBHVWi4AQwCgYIKoZIzj0EAwIw\n-----END CERTIFICATE-----" },
      { link: "remote/old-ci", fingerprint: FP("old-ci"), generation: 2, serial: "02c4e6a8f0b1d3e5", not_after: now + 40 * day, revoked_at: now - 5 * day, certificate: "-----BEGIN CERTIFICATE-----\nMIIBxTCCAWugAwIBAgIIAsTmqPCx0+UwCgYIKoZIzj0EAwIw\n-----END CERTIFICATE-----" },
    ],
  };
})();

// 监控夹具：后端时间是毫秒
const MONITOR = (() => {
  const now = Date.now();
  const min = 60_000;
  const item = (path, name, kind, category, service, uid, mode, is_dir = true) => ({ path, name, kind, category, service, uid, gid: uid, mode, is_dir, first_seen: now - 40 * 1440 * min, last_seen: now - 12 * min });
  const f = (id, kind, subject, detail, severity, ageMin, extra = {}) => ({ id, kind, subject, detail, severity, declared: false, first_seen: now - ageMin * min, last_seen: now - 12 * min, resolved_at: 0, ...extra });
  return {
    items: {
      registered: [
        item("/srv/airctl/services/web", "web", "systemd", "registered", "web", 1001, 0o755),
        item("/srv/airctl/services/web/uploads", "uploads", "systemd", "registered", "web", 1001, 0o777),
        item("/srv/airctl/services/api", "api", "docker", "registered", "api", 1002, 0o750),
        item("/srv/airctl/services/api/data", "data", "docker", "registered", "api", 0, 0o700),
        item("/srv/airctl/services/grafana", "grafana", "docker", "registered", "grafana", 472, 0o755),
        item("/srv/airctl/services/backup", "backup", "systemd", "registered", "backup", 1003, 0o750),
        item("/srv/airctl/services/backup/backup.timer", "backup.timer", "systemd", "registered", "backup", 0, 0o644, false),
      ],
      unregistered: [item("/srv/airctl/services/old-blog", "old-blog", "", "unregistered", "", 1000, 0o755), item("/srv/airctl/services/tmp-test.sh", "tmp-test.sh", "", "unregistered", "", 1000, 0o775, false)],
      system: [item("/srv/airctl", "airctl", "", "system", "", 0, 0o755), item("/srv/airctl/state", "state", "", "system", "", 0, 0o700)],
    },
    last_scan: { mode: "full", started_at: now - 14 * min, finished_at: now - 14 * min + 3200, complete: true, entries: 1284, findings: 5 },
    findings: [
      f(11, "world_writable", "/srv/airctl/services/web/uploads", "mode 0777: anyone on the host can write here", "warn", 3 * 1440),
      f(12, "owner_mismatch", "/srv/airctl/services/api/data", "owned by uid 0, service runs as uid 1002", "warn", 260),
      f(13, "unregistered", "/srv/airctl/services/old-blog", "no registered service claims this entry", "warn", 9 * 1440),
      f(14, "external_dep", "/opt/shared/fonts", "grafana reads a path outside the managed root", "info", 20 * 1440, { declared: true }),
      f(15, "symlink_escape", "/srv/airctl/services/web/current", "symlink points to /home/li/build", "warn", 50),
      f(16, "path_missing", "/srv/airctl/services/backup/archive", "declared path does not exist", "info", 5 * 1440, { resolved_at: now - 2 * 1440 * min }),
    ],
  };
})();

export function createCtlFixtures({ theme = "dark", admin = false, gateway = "running" } = {}) {
  let linkCerts = LINK_CERTS.map((c) => ({ ...c }));
  const gatewaySites = GATEWAY_SITES.map((s) => ({ ...s }));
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
        "system.status": allow(), "system.health": allow(), "service.list": allow(), "gateway.status": allow(), "gateway.site.list": allow(), "cert.list": allow(), "cert.show": allow(), "cert.acme": allow("write", "click"), "cert.delete": allow("write", "hold"),
        ...(admin
          ? {
              "identity.account.list": allow(), "identity.account.create": allow("write", "click"), "identity.account.disable": allow("write", "hold"), "identity.account.enable": allow("write", "click"), "identity.account.delete": allow("write", "hold"),
              "identity.account.role.add": allow("write", "hold"), "identity.account.role.remove": allow("write", "hold"), "policy.show": allow(), "policy.role.show": allow(), "policy.role.history": allow(),
              "policy.role.rollback": allow("write", "hold"), "policy.role.reset": allow("write", "hold"), "identity.oidc.client.list": allow(), "identity.oidc.client.delete": allow("write", "hold"),
              "identity.oidc.key.list": allow(), "identity.oidc.key.rotate": allow("write", "hold"), "cert.remote.list": allow(), "cert.remote.revoke": allow("write", "hold"),
              "cert.link.list": allow(), "cert.link.revoke": allow("write", "hold"), "gateway.site.set": allow("write", "click"), "gateway.site.delete": allow("write", "hold"), "gateway.apply": allow("write", "hold"),
            }
          : { "identity.account.list": deny("class-admin-only") }), "audit.authz.list": allow(), "audit.exec.list": allow(), "audit.authz.verify": allow(), "audit.exec.verify": allow(),
        "notify.list": allow(), "notify.read": allow("write"), "notify.read_all": allow("write"),
        "monitor.items": allow(), "monitor.findings": allow(), "monitor.scan": allow("write", "click"), "monitor.check": allow(), "plugin.list": allow(), "system.settings.show": allow(),
        "policy.factory.show": allow(), "policy.factory.dismiss": allow("write"),
        "setting.system.set": deny("class-admin-only", "write"),
      },
    }),
    "policy.explain": (p) => ({ subject: p.subject || "zhu", op: p.op, resource: p.resource, decision: { allow: false, rule: "", reason: p.op + " 属于 admin-only 类，只有 admin 角色可以执行", reason_code: "class-admin-only", scope: "", roles: ["role:member`3", "role:ops`2"], authz_revision: 42 }, trace: ["class " + p.op + " = admin-only", "subject " + (p.subject || "zhu") + " holds member`3, ops`2", "admin-only needs role admin → deny"] }),
    "audit.authz.list": (p) => AUDIT.authz.slice(-(p.limit || 100)),
    "audit.exec.list": (p) => AUDIT.exec.slice(-(p.limit || 100)),
    "audit.authz.verify": () => ({ records: AUDIT.authz.length, ok: true, head: AUDIT.authz.at(-1).hash, message: "chain intact" }),
    "audit.exec.verify": () => ({ records: AUDIT.exec.length, ok: true, head: AUDIT.exec.at(-1).hash, message: "chain intact" }),
    "monitor.items": () => ({ ...MONITOR.items, last_scan: MONITOR.last_scan }),
    "monitor.findings": (p) => ({ findings: MONITOR.findings.filter((f) => !p.open || !f.resolved_at) }),
    "monitor.scan": () => MONITOR.last_scan,
    "monitor.check": (p) => ({ service: p.name, status: "warn", checks: [{ name: "unit", status: "pass", detail: "active (running) for 10s" }, { name: "port 3000", status: "pass", detail: "listening" }, { name: "path uploads", status: "warn", detail: "mode 0777" }] }),
    "system.health": () => ({ operations: 1284, failed: 3, unfinished: 0, audit_records: 1284, audit_chain: "ok" }),
    "system.settings.show": () => ({
      daemon: { root: "/srv/airctl", socket: "/run/airctl/daemon.sock", unit_dir: "/etc/systemd/system", ctl_unit: "airctl-ctl.service", ctl_user: "airctl-ctl" },
      ctl: { configured: true, session_ttl_seconds: 43200, read_only: false, link_mode: "unix", link_listen: "/run/airctl/link.sock", oidc_issuer: "https://ctl.aircreach.dev", remote_cli_listen: "127.0.0.1:7443", remote_cli_session_ttl_seconds: 3600 },
      links: [{ link: "ctl", current: 3 }],
      editable: [
        { key: "identity.login.max_failures", current: 5, default: 5, min: 3, max: 20, note: "failed sign-ins before an account is locked" },
        { key: "identity.login.lock_seconds", current: 900, default: 900, min: 60, max: 86400, note: "how long a lockout lasts" },
        { key: "identity.oidc.rotation_grace_seconds", current: 1800, default: 600, min: 60, max: 86400, note: "how long a retired signing key still verifies", updated_by: "zhu", updated_at: 1765400000 },
        { key: "cert.notice_days", current: 21, default: 14, min: 1, max: 60, note: "days before expiry a certificate notice goes out", updated_by: "li", updated_at: 1765100000 },
      ],
    }),
    "identity.account.list": () => IDENTITY.accounts,
    "policy.show": () => ({ roles: IDENTITY.roles }),
    "policy.role.show": (p) => {
      const role = IDENTITY.roles.find((r) => r.name === p.name);
      return { role, current: (IDENTITY.versions[p.name] || []).find((v) => v.version === role.version) || null };
    },
    "policy.role.history": (p) => ({ versions: IDENTITY.versions[p.name] || [] }),
    "identity.oidc.client.list": () => IDENTITY.clients,
    "identity.oidc.key.list": () => IDENTITY.keys,
    "cert.remote.list": () => ({ certs: IDENTITY.remote }),
    "gateway.status": () => {
      const now = Math.floor(Date.now() / 1000);
      const backoff = gateway === "backoff";
      return {
        phase: backoff ? "backoff" : "running",
        generation: backoff ? 7 : 4,
        pid: backoff ? 0 : 20417,
        started_at: now - (backoff ? 95 : 3 * 3600 + 600),
        restarts: backoff ? 3 : 0,
        retry_at: backoff ? now + 24 : undefined,
        last_exit: backoff ? "exit status 1" : undefined,
        sandbox: "landlock ABI 6",
        sites: gatewaySites.length,
        certs: [
          { name: "aircreach.dev", target: "/var/lib/airctl/place/aircreach.dev/g3", fingerprint: CERTS[0].fingerprint, previous_target: "/var/lib/airctl/place/aircreach.dev/g2", previous_fingerprint: CERTS[1].fingerprint },
          { name: "api", target: "/var/lib/airctl/place/api/g1", fingerprint: CERTS[1].fingerprint },
        ],
      };
    },
    "gateway.site.list": () => ({ sites: gatewaySites }),
    "gateway.site.set": (p) => (gatewaySites.splice(0, gatewaySites.length, p.site, ...gatewaySites.filter((s) => s.name !== p.site.name)), { op_id: "op-1", message: "stored" }),
    "gateway.site.delete": (p) => (gatewaySites.splice(0, gatewaySites.length, ...gatewaySites.filter((s) => s.name !== p.name)), { op_id: "op-2", message: "deleted" }),
    "gateway.apply": () => ({ op_id: "op-3", message: "applied" }),
    "cert.link.list": () => ({ certs: linkCerts }),
    "cert.link.revoke": (p) => {
      const now = Math.floor(Date.now() / 1000);
      const cur = linkCerts.find((c) => c.serial === p.serial);
      const revoked = { ...cur, revoked_at: now };
      const next = { ...cur, generation: cur.generation + 1, serial: "c0" + cur.serial.slice(2), fingerprint: FP("next" + cur.serial), not_after: now + 90 * 86400 };
      linkCerts = [...linkCerts.map((c) => (c.serial === p.serial ? revoked : c)), next];
      return { op_id: "op-9", revoked, current: next };
    },
    "cert.list": () => ({ certs: CERTS.map((c) => ({ ...c, chain: undefined })) }),
    "cert.show": (p) => CERTS.find((c) => c.name === p.name),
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
