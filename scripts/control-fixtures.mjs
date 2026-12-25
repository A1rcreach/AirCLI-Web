/**
 * 截图用的控制服务夹具（测试替身，只给 scripts/ 用；生产代码里没有假实现）。
 * 用 Playwright 的 route 拦截 /api/op/*，按 op 返回契约形状的数据；setting.set 会改动内存里的值。
 * /api/contract 另由 createContractFixture 拦截（网页打开时先核对契约指纹）。
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const allow = (effect = "read", confirm = "none") => ({ allow: true, effect, confirm });
const deny = (reason_code, effect = "read") => ({ allow: false, reason_code, effect, confirm: "none" });

const text = (zh, en, values) => ({ "zh-CN": { title: zh, help: "", values: values?.zh }, en: { title: en, help: "", values: values?.en } });
const CATALOG = {
  digest: "shots-2",
  unchanged: false,
  categories: { appearance: { "zh-CN": "外观", en: "Appearance" }, interaction: { "zh-CN": "确认与交互", en: "Confirmation & interaction" }, plugins: { "zh-CN": "插件", en: "Plugins" } },
  items: [
    { key: "ui.theme", scope: "account", kind: "enum", default: "dark", values: ["system", "light", "dark", "glass", "violet", "slate", "lumen"], category: "appearance", order: 10, security: false, lockable: false, floor: false, public: false, text: text("主题", "Theme", { zh: { system: "跟随系统", light: "浅色", dark: "深色", glass: "玻璃", violet: "紫暗", slate: "冷灰暗", lumen: "曜光" }, en: { system: "System", light: "Light", dark: "Dark", glass: "Glass", violet: "Violet", slate: "Slate", lumen: "Lumen" } }) },
    { key: "ui.density", scope: "account", kind: "enum", default: "comfortable", values: ["comfortable", "compact"], category: "appearance", order: 20, security: false, lockable: false, floor: false, public: false, text: text("密度", "Density", { zh: { comfortable: "舒适", compact: "紧凑" }, en: { comfortable: "Comfortable", compact: "Compact" } }) },
    { key: "ui.confirm_hold_ms", scope: "account", kind: "int", default: 1200, min: 800, max: 3000, step: 100, category: "interaction", order: 10, security: true, lockable: true, floor: true, public: false, text: text("按住确认时长", "Hold-to-confirm duration") },
  ],
};

// 前端提示登记过的其余键（开发构建会校验提示的键都在目录里），只给最小描述
const MINOR = [
  ["ui.tooltip_delay_ms", "account", "int", 300, "interaction", { min: 0, max: 1500, step: 100 }],
  ["ui.toast_duration_ms", "account", "int", 5000, "interaction", { min: 3000, max: 15000, step: 1000 }],
  ["ui.font_scale", "account", "int", 100, "appearance", { min: 90, max: 125, step: 5 }],
  ["ui.byte_unit", "account", "enum", "iec", "appearance", { values: ["iec", "si"] }],
  ["service.list_width", "account", "int", 360, "appearance", { min: 280, max: 640, step: 20 }],
  ["service.logs_tail", "account", "enum", "500", "lists", { values: ["100", "500", "1000", "2000"] }],
  ["service.logs_timestamps", "account", "bool", true, "lists", {}],
  ["service.logs_wrap", "account", "bool", false, "lists", {}],
  ["ui.confirm_method", "account", "enum", "hold", "interaction", { values: ["hold", "type"] }],
  ["ui.shortcuts_go_to", "account", "list", [], "interaction", { pattern: "[a-z0-9]( [a-z0-9]){0,2}=[a-z][a-z0-9_-]{0,31}", max_items: 50 }],
  ["plugin.risk_detail", "account", "enum", "full", "plugins", { values: ["summary", "full"] }],
  ["plugin.notify_events", "account", "list", ["installed", "updated", "permission_changed", "globally_disabled"], "plugins", { values: ["installed", "updated", "permission_changed", "globally_disabled"], max_items: 4 }],
  ["plugin.allow_forms", "system", "bool", true, "plugins", {}],
  ["plugin.allow_popups", "system", "bool", true, "plugins", {}],
  ["plugin.allow_external_origins", "system", "bool", true, "plugins", {}],
  ["plugin.allow_inspector", "system", "bool", true, "plugins", {}],
  ["plugin.rules", "system", "list", [], "plugins", { pattern: "(allow|block) (signer:[A-Za-z0-9:_-]{1,128}|[a-z0-9][a-z0-9._-]{0,63}(@[A-Za-z0-9._+-]{1,64})?)", max_items: 200 }],
  ["discovery.docker.mode", "system", "enum", "auto", "operations", { values: ["auto", "suggest", "off"] }],
  ["discovery.docker.stable_seconds", "system", "int", 60, "operations", { min: 0, max: 3600, step: 1 }],
  ["discovery.docker.exclude_names", "system", "list", [], "operations", { pattern: "[A-Za-z0-9_.*?\\[\\]-]{1,128}", max_items: 100 }],
  ["discovery.docker.include_stopped", "system", "bool", true, "operations", {}],
  ["discovery.docker.gc_grace_minutes", "system", "int", 60, "operations", { min: 1, max: 10080, step: 1 }],
  ["discovery.docker.cadence_seconds", "system", "int", 30, "operations", { min: 5, max: 3600, step: 1 }],
  ["monitor.collect.default_interval_seconds", "system", "int", 60, "operations", { min: 5, max: 3600, step: 5 }],
  ["monitor.collect.min_interval_seconds", "system", "int", 10, "operations", { min: 5, max: 300, step: 5 }],
  ["monitor.collect.retention_days", "system", "int", 7, "operations", { min: 1, max: 90, step: 1 }],
];
// 列配置：取值是列 id，文案按取值下发
const COLUMNS = [
  ["cert.columns", "证书表的列", "Certificate columns", { name: ["名字", "Name"], kind: ["类型", "Kind"], domains: ["域名", "Domains"], issuer: ["签发者", "Issuer"], not_after: ["到期时间", "Expires"], source: ["来源", "Source"] }],
  ["identity.columns", "账号表的列", "Account columns", { name: ["账号", "Account"], roles: ["角色", "Roles"], host: ["本机账号", "Host account"], totp: ["两步验证", "Two-step"], disabled: ["状态", "Status"], locked_until: ["锁定到", "Locked until"], created_at: ["创建", "Created"] }],
  ["gateway.columns", "站点表的列", "Site columns", { name: ["站点", "Site"], domain: ["域名", "Domains"], upstream: ["上游", "Upstream"], cert: ["证书", "Certificate"] }],
  ["audit.columns", "审计表的列", "Audit columns", { time: ["时间", "Time"], account: ["账号", "Account"], entry: ["入口", "Entry"], op: ["操作", "Operation"], target: ["对象", "Target"], result: ["结果", "Result"], request_id: ["请求 ID", "Request ID"] }],
];
CATALOG.categories.lists = { "zh-CN": "列表", en: "Lists" };
CATALOG.categories.operations = { "zh-CN": "调和、证书提醒与发现", en: "Reconcile, certificate notices and discovery" };
CATALOG.items.push(
  ...COLUMNS.map(([key, zh, en, labels], i) => {
    const ids = Object.keys(labels);
    return { key, scope: "account", kind: "list", default: ids, values: ids, max_items: ids.length, category: "lists", order: 50 + i, security: false, lockable: false, floor: false, public: false, text: text(zh, en, { zh: Object.fromEntries(ids.map((id) => [id, labels[id][0]])), en: Object.fromEntries(ids.map((id) => [id, labels[id][1]])) }) };
  }),
  { key: "audit.default_range", scope: "account", kind: "enum", default: "24h", values: ["1h", "24h", "7d", "30d"], category: "lists", order: 60, security: false, lockable: false, floor: false, public: false, text: text("审计默认范围", "Audit default range", { zh: { "1h": "最近 1 小时", "24h": "最近 24 小时", "7d": "最近 7 天", "30d": "最近 30 天" }, en: { "1h": "Last hour", "24h": "Last 24 hours", "7d": "Last 7 days", "30d": "Last 30 days" } }) },
);
CATALOG.items.push(...MINOR.map(([key, scope, kind, def, category, range], i) => ({ key, scope, kind, default: def, ...range, category, order: 100 + i, security: false, lockable: false, floor: false, public: false, text: text(key, key) })));

// 审计夹具：确定性生成的决定链（意图 + 结果按请求配对，哈希首尾相接），以及执行审计
const AUDIT = (() => {
  const hex = (n) => Array.from({ length: 64 }, (_, i) => "0123456789abcdef"[(n * 7 + i * 13 + ((n * i) % 11)) % 16]).join("");
  const plan = [
    ["zhu", "web", "service.restart", "allow", "ok", "service:web"], ["li", "remote-cli", "identity.account.delete", "deny", "", "account:old-intern"], ["zhu", "web", "cert.acme", "allow", "ok", "system"],
    ["ops-bot", "oidc", "service.list", "allow", "ok", ""], ["wang", "web:plugin:grafana", "service.discovery.items", "allow", "ok", "system"], ["zhu", "cli", "access.role.edit", "allow", "dry-run", "system"],
    ["zhu", "cli", "access.role.edit", "allow", "ok", "system"], ["li", "web", "service.stop", "deny", "", "service:api"], ["", "", "cert.renew", "allow", "ok", "system"], ["wang", "web", "gateway.site.set", "allow", "AIR-CONFLICT", "system"],
  ];
  const AUDIT_START = Math.floor(Date.now() / 1000) - 36 * 1370 - 600; // 最后一条在十分钟前，默认范围（24 小时）内能看到
  const authz = [];
  const exec = [];
  let seq = 0;
  let prev = "";
  let eseq = 0;
  for (let i = 0; i < 36; i++) {
    const [account, via, op, decision, outcome, target] = plan[i % plan.length];
    const ts = AUDIT_START + i * 1370;
    const rid = "req-" + (4100 + i).toString(16);
    const roles = account === "zhu" ? ["admin"] : account ? ["role/member@3"] : [];
    const push = (r) => {
      seq += 1;
      const hash = hex(seq);
      authz.push({ seq, ts, request_id: rid, account, via: via || "system", op, target, request_sha256: hex(seq + 500), rule: "", reason_code: "", detail: "", roles: [], authz_revision: 0, outcome: "", code: "", exec_seq: 0, decision: "", ...r, prev_hash: prev, hash });
      prev = hash;
    };
    const denied = decision === "deny";
    push({ phase: "intent", decision, rule: denied ? "builtin/deny" : !account ? "internal/cert-renew" : account === "zhu" ? "builtin/admin" : "role/member@3", reason_code: denied ? "no-role" : !account ? "auto-renew" : account === "zhu" ? "admin" : "role", detail: denied ? "no role of member lists " + op : "", roles, authz_revision: 42 });
    if (denied) continue;
    const ok = outcome === "ok" || outcome === "dry-run";
    let execSeq = 0;
    if (ok && /restart|stop|edit|acme|renew|set/.test(op) && outcome !== "dry-run") {
      eseq += 1;
      execSeq = eseq;
      exec.push({ seq: eseq, ts: ts + 1, uid: 0, pid: 2100 + eseq, account: account || "internal/cert-renew", delegate: "control-service", via: via || "system", op: "plan.apply", target, request_sha256: hex(eseq + 900), decision: "allow", rule: "internal/control-service", reason_code: "control-service", detail: "", outcome: "ok", code: "", op_id: "op-" + (9000 + eseq), request_id: rid, phase: "result", prev_hash: exec.length ? exec.at(-1).hash : "", hash: hex(eseq + 2000) });
    }
    push({ phase: "result", outcome: ok ? outcome : "error", code: ok ? "" : outcome, exec_seq: execSeq });
  }
  // 敏感请求：意图记录保存脱敏投影（body），授权层的结果记录 body 为空；plan.apply 落到主机代理，
  // 执行审计的意图保存同一份投影，结果保存返回的计划状态（不是请求）
  {
    const ts = AUDIT_START + 36 * 1370;
    const projection = JSON.stringify({ op: "plan.apply", params: { key: "cert-import-7f3a", kind: "cert", ops: [{ op: "cert.import", target: "cert:api" }] } });
    const rid = "req-plan-7f3a";
    const authzPush = (r) => {
      seq += 1;
      const hash = hex(seq);
      authz.push({ seq, ts, request_id: rid, account: "control-service", via: "system", op: "plan.apply", target: "system", request_sha256: hex(seq + 500), body: "", rule: "internal/control-service", reason_code: "control-service", detail: "", roles: [], authz_revision: 42, outcome: "", code: "", exec_seq: 0, decision: "", ...r, prev_hash: prev, hash });
      prev = hash;
    };
    eseq += 1;
    const execPush = (r) => {
      const hash = hex(eseq + 2000);
      exec.push({ seq: eseq, ts: ts + 1, uid: 0, pid: 2100 + eseq, account: "control-service", delegate: "", via: "system", op: "plan.apply", target: "system", request_sha256: hex(eseq + 900), body: "", decision: "allow", rule: "internal/control-service", reason_code: "control-service", detail: "", outcome: "", code: "", op_id: "op-" + (9000 + eseq), request_id: rid, prev_hash: exec.length ? exec.at(-1).hash : "", hash, ...r });
    };
    execPush({ phase: "intent", body: projection });
    eseq += 1;
    execPush({ phase: "result", outcome: "ok", body: JSON.stringify({ plan_id: "plan-7f3a", state: "applied" }) });
    authzPush({ phase: "intent", decision: "allow", body: projection });
    authzPush({ phase: "result", outcome: "ok", exec_seq: eseq });

    const loginRid = "req-login-alice";
    seq += 1;
    const hash = hex(seq);
    authz.push({ seq, ts: ts + 5, phase: "intent", request_id: loginRid, account: "alice", via: "web", op: "identity.login", target: "", request_sha256: hex(seq + 500), body: JSON.stringify({ op: "identity.login", params: { account: "alice" } }), decision: "allow", rule: "builtin/anonymous", reason_code: "", detail: "", roles: [], authz_revision: 42, outcome: "", code: "", exec_seq: 0, prev_hash: prev, hash });
  }
  for (const r of [...authz, ...exec]) r.body ??= "";
  return { authz, exec };
})();

// 服务端的审计查询：新的在前；account 精确，op 以“.”结尾按前缀否则精确，outcome 匹配 decision 或 outcome，target 精确，via 是入口（web 也含 web:<插件>），request_id 精确，since <= ts < until；游标是上一页最后一条的序号
function auditPage(all, p) {
  const before = p.cursor ? Number(p.cursor) : Infinity;
  const hits = [...all]
    .reverse()
    .filter(
      (r) =>
        r.seq < before &&
        (!p.kind || r.phase === p.kind) &&
        (!p.account || r.account === p.account) &&
        (!p.op || (p.op.endsWith(".") ? r.op.startsWith(p.op) : r.op === p.op)) &&
        (!p.outcome || r.decision === p.outcome || r.outcome === p.outcome) &&
        (!p.target || r.target === p.target) &&
        (!p.via || r.via === p.via || r.via.startsWith(p.via + ":")) &&
        (!p.request_id || r.request_id === p.request_id) &&
        (!p.since || r.ts >= p.since) &&
        (!p.until || r.ts < p.until),
    );
  const limit = p.limit || 100;
  const records = hits.slice(0, limit);
  return { records, ...(hits.length > limit ? { next_cursor: String(records.at(-1).seq) } : {}) };
}

// 证书夹具：到期时间相对“现在”，各档都有
const FP = (s) => Array.from({ length: 64 }, (_, i) => "0123456789abcdef"[(s.charCodeAt(i % s.length) * 11 + i * 3) % 16]).join("");
const CHANNEL_CA_PEM = "-----BEGIN CERTIFICATE-----\nMIIBkTCCATegAwIBAgIBATAKBggqhkjOPQQDAjAaMRgwFgYDVQQDEw9haXJjdGwgbGlu\nayBDQTAeFw0yNjEyMDEwMDAwMDBaFw0zNjEyMDEwMDAwMDBa\n-----END CERTIFICATE-----";
const CHANNEL_CERTS = (() => {
  const now = Math.floor(Date.now() / 1000);
  const day = 86400;
  const leaf = (n) => "-----BEGIN CERTIFICATE-----\nMIIBfzCCASWgAwIBAgIIc3RsaW5r" + "QUJDREVGR0hJSktMTU5PUFFSU1RVVldY".slice(0, 8 + n) + "\n-----END CERTIFICATE-----\n" + CHANNEL_CA_PEM;
  const mk = (generation, serial, issued, revoked) => ({ channel: "ctl", generation, serial, not_after: now + (issued + 90) * day, ...(revoked ? { revoked_at: now + revoked * day } : {}), fingerprint: FP("ctl" + serial), certificate: leaf(generation) });
  return [mk(1, "51c0e2a9f7d34b18", -200, -110), mk(2, "7e94b0c3a1d25f66", -110, -40), mk(3, "a3f81d06c2e9b745", -40, 0)];
})();

const GATEWAY_SITES = [
  { name: "aircreach", hosts: ["aircreach.dev", "www.aircreach.dev"], cert: "aircreach.dev", routes: [{ path: "/", upstream: "console" }, { path: "/grafana", upstream: "127.0.0.1:3000" }] },
  { name: "api", hosts: ["api.aircreach.dev"], cert: "api", routes: [{ path: "/", upstream: "unix:/run/api/api.sock" }] },
  { name: "status", hosts: ["status.aircreach.dev"], cert: "status", routes: [{ path: "/", upstream: "127.0.0.1:3002" }] },
  { name: "shop-draft", hosts: ["shop.aircreach.dev"], cert: "", routes: [{ path: "/", upstream: "127.0.0.1:8080" }] },
];

const CERTS = (() => {
  const now = Math.floor(Date.now() / 1000);
  const day = 86400;
  const pem = (n) => Array.from({ length: n }, (_, i) => "-----BEGIN CERTIFICATE-----\nMIIF" + "QzCCBCugAwIBAgISA".repeat(3) + i + "\n" + "kZ2Vyc2lnbjEwMC4GA1UECxMn".repeat(2) + "\n-----END CERTIFICATE-----").join("\n");
  const fp = (s) => Array.from({ length: 64 }, (_, i) => "0123456789abcdef"[(s.charCodeAt(i % s.length) * 7 + i * 5) % 16]).join("");
  const KINDS = { aircreach: "ecdsa-p256", api: "ecdsa-p384", grafana: "ecdsa-p256", status: "rsa-2048", docs: "ecdsa-p256", intranet: "rsa-4096", legacy: "rsa-2048" };
  const mk = (name, domains, days, source = "acme", issuer = "Let's Encrypt R11") => ({ name, source, kind: KINDS[name.split(".")[0]] ?? "ecdsa-p256", domains, issuer, not_before: now + (days - 90) * day, not_after: now + days * day, fingerprint: fp(name) });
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

// 身份夹具：账号、角色版本（member 有预置模板）、OIDC 客户端与签名密钥、远程命令行客户端证书
// 登录会话夹具：时间相对“现在”
const SESSIONS = (() => {
  const now = Math.floor(Date.now() / 1000);
  const mk = (id, account, via, age, seen, current = false) => ({ id, account, via, created_at: now - age, last_seen_at: now - seen, expires_at: now - age + 7 * 86400, current });
  return [mk("s-7f3a", "zhu", "web", 3600, 20, true), mk("s-81c2", "zhu", "remote-cli", 86400, 7200), mk("s-90de", "zhu", "web", 3 * 86400, 86400), mk("s-a1b4", "li", "web", 7200, 600)];
})();

const IDENTITY = (() => {
  const now = Math.floor(Date.now() / 1000);
  const day = 86400;
  const r = (ops, names = [], kinds = [], plain_only = false) => ({ ops, selector: { names, kinds, plain_only } });
  const managed = [r(["service.status", "service.logs", "service.list"]), r(["notify.list", "notify.read"]), r(["cert.list"])];
  const v = (role, version, rules, source, digest, template_digest, created_by, ago) => ({ role, version, rules, digest, source, template_digest, created_by, created_at: now - ago * day });
  const versions = {
    member: [
      v("member", 1, managed, "managed", "3f9a1c0e7b2d44aa91c2", "3f9a1c0e7b2d44aa91c2", "airctl", 120),
      v("member", 2, [...managed, r(["service.restart"], ["web", "api"])], "edit", "a1b2c3d4e5f60718293a", "3f9a1c0e7b2d44aa91c2", "zhu", 64),
      v("member", 3, [...managed, r(["service.restart", "service.start", "service.stop"], ["web", "api"]), r(["gateway.status"])], "edit", "c0ffee11223344556677", "3f9a1c0e7b2d44aa91c2", "zhu", 21),
      v("member", 4, [managed[0], managed[2], r(["service.restart", "service.start", "service.stop"], ["web", "api"]), r(["gateway.status"])], "edit", "8c21de9f0a6b13ce77aa", "3f9a1c0e7b2d44aa91c2", "li", 3),
    ],
    deployer: [
      v("deployer", 1, [r(["service.*"], [], ["docker"])], "edit", "d1d1d1d1d1d1d1d1d1d1", "", "zhu", 40),
      v("deployer", 2, [r(["service.*"], [], ["docker", "systemd"], true), r(["audit.exec.list"])], "edit", "d2d2d2d2d2d2d2d2d2d2", "", "zhu", 9),
    ],
    viewer: [v("viewer", 1, [r(["service.status", "service.logs"]), r(["service.monitor.findings"])], "edit", "e1e1e1e1e1e1e1e1e1e1", "", "zhu", 30)],
  };
  return {
    accounts: [
      { name: "zhu", roles: ["admin"], host: "zhu", host_uid: 1000, disabled: false, password: true, totp: true, note: "所有者", created_at: now - 200 * day },
      { name: "li", roles: ["member", "deployer"], host: "li", host_uid: 1001, disabled: false, password: true, totp: true, note: "运维", created_at: now - 90 * day },
      { name: "wang", roles: ["member"], disabled: false, password: true, totp: false, locked_until: now + 600, created_at: now - 60 * day },
      { name: "ci-bot", roles: ["deployer"], host: "deploy", host_uid: 998, disabled: false, password: true, totp: false, note: "CI 部署", created_at: now - 45 * day },
      { name: "chen", roles: ["viewer"], disabled: false, password: false, totp: false, note: "新同事", created_at: now - 2 * day },
      { name: "old-intern", roles: ["member"], disabled: true, password: true, totp: false, created_at: now - 300 * day },
    ],
    roles: [
      { name: "admin", builtin: true, note: "全部权限，锁定", version: 0, created_by: "", created_at: now - 200 * day },
      { name: "member", builtin: true, note: "预置角色", version: 4, created_by: "airctl", created_at: now - 200 * day },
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
      { channel: "remote/zhu-laptop", fingerprint: FP("zhu-laptop"), generation: 3, serial: "4f1a9c02be77d310", not_after: now + 80 * day, certificate: "-----BEGIN CERTIFICATE-----\nMIIBxzCCAW2gAwIBAgIIT xqcAr533EDAKBggqhkjOPQQDAjAa\n-----END CERTIFICATE-----" },
      { channel: "remote/li-desktop", fingerprint: FP("li-desktop"), generation: 1, serial: "9be0c11d55a2e004", not_after: now + 12 * day, certificate: "-----BEGIN CERTIFICATE-----\nMIIBxjCCAWygAwIBAgIIm+DBHVWi4AQwCgYIKoZIzj0EAwIw\n-----END CERTIFICATE-----" },
      { channel: "remote/old-ci", fingerprint: FP("old-ci"), generation: 2, serial: "02c4e6a8f0b1d3e5", not_after: now + 40 * day, revoked_at: now - 5 * day, certificate: "-----BEGIN CERTIFICATE-----\nMIIBxTCCAWugAwIBAgIIAsTmqPCx0+UwCgYIKoZIzj0EAwIw\n-----END CERTIFICATE-----" },
    ],
  };
})();

// 监控夹具：后端时间是毫秒
let discoveryDirs = [];
const MONITOR = (() => {
  const now = Date.now();
  const min = 60_000;
  const item = (path, name, kind, category, service, uid, mode, is_dir = true) => ({ path, name, kind, category, service, uid, gid: uid, mode, is_dir, first_seen: now - 40 * 1440 * min, last_seen: now - 12 * min });
  const f = (id, kind, subject, detail, severity, ageMin, extra = {}) => ({ id, kind, subject, detail, severity, declared: false, first_seen: now - ageMin * min, last_seen: now - 12 * min, resolved_at: 0, ...extra });
  return {
    items: {
      service: [
        item("/srv/airctl/services/web", "web", "systemd", "service", "web", 1001, 0o755),
        item("/srv/airctl/services/web/uploads", "uploads", "systemd", "service", "web", 1001, 0o777),
        item("/srv/airctl/services/api", "api", "docker", "service", "api", 1002, 0o750),
        item("/srv/airctl/services/api/data", "data", "docker", "service", "api", 0, 0o700),
        item("/srv/airctl/services/grafana", "grafana", "docker", "service", "grafana", 472, 0o755),
        item("/srv/airctl/services/backup", "backup", "systemd", "service", "backup", 1003, 0o750),
        item("/srv/airctl/services/backup/backup.timer", "backup.timer", "systemd", "service", "backup", 0, 0o644, false),
      ],
      external: [item("/srv/airctl/services/old-blog", "old-blog", "", "external", "", 1000, 0o755), item("/srv/airctl/services/tmp-test.sh", "tmp-test.sh", "", "external", "", 1000, 0o775, false)],
      system: [item("/srv/airctl", "airctl", "", "system", "", 0, 0o755), item("/srv/airctl/state", "state", "", "system", "", 0, 0o700)],
    },
    last_scan: { mode: "full", started_at: now - 14 * min, finished_at: now - 14 * min + 3200, complete: true, entries: 1284, findings: 5 },
    findings: [
      f(11, "world_writable", "/srv/airctl/services/web/uploads", "mode 0777: anyone on the host can write here", "warning", 3 * 1440),
      f(12, "owner_mismatch", "/srv/airctl/services/api/data", "owned by uid 0, service runs as uid 1002", "warning", 260),
      f(13, "external", "/srv/airctl/services/old-blog", "no service covers this entry", "warning", 9 * 1440),
      f(14, "external_dep", "/opt/shared/fonts", "grafana reads a path outside the managed root", "info", 20 * 1440, { declared: true }),
      f(15, "symlink_escape", "/srv/airctl/services/web/current", "symlink points to /home/li/build", "warning", 50),
      f(16, "path_missing", "/srv/airctl/services/backup/archive", "declared path does not exist", "info", 5 * 1440, { resolved_at: now - 2 * 1440 * min }),
    ],
  };
})();

// 服务夹具：与 contract.ts 的 ServiceInfo 同形；能力表与后端 systemd 后端的描述一致（动作 × 相位）
const SVC_CAPS = (phase, { reload = true, stats = true } = {}) => {
  const when = (ok) => (ok ? { ok: true } : { ok: false, reason: "the service is " + phase });
  return {
    ops: {
      start: when(phase === "stopped" || phase === "failed"),
      stop: when(["running", "starting", "degraded", "paused"].includes(phase)),
      restart: when(["running", "degraded", "failed"].includes(phase)),
      reload: reload ? when(phase === "running") : { ok: false, reason: "the unit has no reload command (ExecReload=)" },
      enable: { ok: true },
      disable: { ok: true },
    },
    read: { logs: { ok: true }, "logs.follow": { ok: true }, stats: stats ? { ok: true } : { ok: false, reason: "resource samples exist only for .service units" } },
    ext: {},
    panels: [],
  };
};
const SVC_STATE = { running: ["active", "running"], starting: ["activating", "start"], degraded: ["active", "running"], failed: ["failed", "failed"], stopped: ["inactive", "dead"] };
const svc = (name, phase, o = {}) => {
  const unit = o.unit ?? "airctl-" + name + ".service";
  const [active, sub] = SVC_STATE[phase] ?? ["inactive", "dead"];
  return {
    name, kind: o.kind ?? "app", origin: o.origin ?? "managed", runtime: "systemd", ref: { kind: "systemd", systemd: { unit } }, installed: o.installed ?? true, revision: o.revision ?? 3, changed_at: Math.floor(Date.now() / 1000) - 7200,
    run_as: o.user ?? name, privileged: o.privileged ?? false, phase, ...(o.reason ? { reason: o.reason } : {}),
    native: { systemd: { load_state: "loaded", active_state: active, sub_state: sub, unit_file_state: o.boot ?? "enabled", fragment_path: o.fragment ?? "/etc/systemd/system/" + unit, drop_ins: o.dropIns ?? ["/etc/systemd/system/" + unit + ".d/50-airctl.conf"], exec_start: [o.exec ?? "/srv/" + name + "/bin/" + name], user: o.user ?? name, group: o.user ?? name, working_dir: "/srv/" + name, main_pid: phase === "running" || phase === "degraded" ? o.pid ?? 4000 + name.length * 37 : 0, n_restarts: o.restarts ?? 0, exec_main_status: phase === "failed" ? 1 : 0, can_reload: o.canReload ?? true } },
    capabilities: SVC_CAPS(phase, { reload: o.canReload ?? true }), desired: { state: o.desired ?? "running", enabled: true, policy: o.policy ?? "auto" },
    ports: o.ports ?? [], listening_ports: o.ports ?? [], depends_on: o.deps ?? [], target: o.target ?? "", ...(o.note ? { note: o.note } : {}),
  };
};
const SERVICES = [
  svc("web", "running", { ports: [3000], deps: ["postgres", "redis"], exec: "/srv/web/bin/web --listen 127.0.0.1:3000", restarts: 1 }),
  svc("api", "running", { ports: [8081], deps: ["postgres"], target: "n-edge-a", exec: "/srv/api/bin/api serve --config /etc/api/api.toml" }),
  svc("nginx", "running", { origin: "adopted", unit: "nginx.service", user: "www-data", ports: [80, 443], kind: "proxy", fragment: "/lib/systemd/system/nginx.service", exec: "/usr/sbin/nginx -g 'daemon on; master_process on;'", policy: "observe" }),
  svc("postgres", "running", { origin: "adopted", unit: "postgresql@16-main.service", user: "postgres", ports: [5432], kind: "database", fragment: "/lib/systemd/system/postgresql@.service", exec: "/usr/lib/postgresql/16/bin/postgres -D /var/lib/postgresql/16/main", policy: "observe" }),
  svc("worker", "failed", { reason: "exited with status 1 (3 restarts within 60s)", restarts: 3, deps: ["redis"], exec: "/srv/worker/bin/worker --queue default", canReload: false }),
  svc("redis", "degraded", { origin: "adopted", unit: "redis-server.service", user: "redis", ports: [6379], kind: "cache", reason: "port 6379 answers slowly (p99 840ms)", fragment: "/lib/systemd/system/redis-server.service", exec: "/usr/bin/redis-server /etc/redis/redis.conf --supervised systemd" }),
  svc("metrics", "starting", { kind: "agent", ports: [9100], exec: "/srv/metrics/bin/metrics-agent" }),
  svc("backup", "stopped", { kind: "job", boot: "disabled", desired: "stopped", exec: "/srv/backup/bin/backup --nightly", canReload: false }),
  svc("grafana", "absent", { installed: false, kind: "app", boot: "", desired: "running", note: "等待收养 grafana-server.service" }),
];
SERVICES[8].native = undefined;
// 记录本身排除的生命周期操作折进能力表（后端 capabilities()）：只登记的服务 AirCreach 从不改它，未安装的 managed 服务还没有东西可管；读操作照运行时的
// 扩展写同样折：登记的一律不可，未安装的 managed 全部不可（读保留）；受管容器换掉对象的扩展用 install/uninstall
const EXT_READS = ["top", "logs.export", "pods", "related", "hpa", "history", "backup.list", "image.check", "compose.show", "compose.files"];
const EXT_REPLACES = ["remove", "purge", "recreate"];
const foldOrigin = (s) => {
  const why = s.origin === "registered" ? "service " + s.name + " is registered; AirCreach never changes it" : s.origin === "managed" && !s.installed ? "service " + s.name + " is not installed" : "";
  if (why && s.capabilities) {
    const ext = Object.fromEntries(Object.entries(s.capabilities.ext).map(([n, sup]) => [n, EXT_READS.includes(n) && s.installed ? sup : { ok: false, reason: why }]));
    s.capabilities = { ops: Object.fromEntries(Object.keys(s.capabilities.ops).map((op) => [op, { ok: false, reason: why }])), read: s.capabilities.read, ext, panels: s.capabilities.panels };
  } else if (s.origin === "managed" && s.runtime === "docker" && s.capabilities) {
    s.capabilities.ext = Object.fromEntries(Object.entries(s.capabilities.ext).map(([n, sup]) => [n, EXT_REPLACES.includes(n) ? { ok: false, reason: "service " + s.name + " is managed by AirCreach: service uninstall removes its container, service install creates it" } : sup]));
  }
};
SERVICES[8].capabilities = { ext: {}, panels: [], ops: Object.fromEntries(["start", "stop", "restart", "reload", "enable", "disable"].map((a) => [a, { ok: false, reason: "the unit does not exist" }])), read: { logs: { ok: false, reason: "the unit does not exist" }, "logs.follow": { ok: false, reason: "the unit does not exist" }, stats: { ok: false, reason: "the unit does not exist" } } };
// 容器能力照后端 docker.Describe：启动、停止、重启看容器状态；没有 reload；开机启动是重启策略（enable 设 unless-stopped，disable 设 no）；扩展看容器状态
const ACT_FROM = { start: ["created", "exited"], stop: ["running", "restarting", "paused"], restart: ["running", "exited"] };
const notWhile = (status) => ({ ok: false, reason: "not while the container is " + status });
const ctrOps = (status, restart) => ({
  ...Object.fromEntries(Object.entries(ACT_FROM).map(([a, from]) => [a, from.includes(status) ? { ok: true } : notWhile(status)])),
  reload: { ok: false, reason: "a container has no reload (a signal is not one)" },
  enable: restart === "no" ? { ok: true } : { ok: false, reason: "the engine restarts the container already (restart policy " + restart + ")" },
  disable: restart === "no" ? { ok: false, reason: "the engine does not restart the container (restart policy no)" } : { ok: true },
});
const ctrExt = (status) => ({
  pause: status === "running" ? { ok: true } : notWhile(status),
  unpause: status === "paused" ? { ok: true } : notWhile(status),
  kill: ["running", "paused", "restarting"].includes(status) ? { ok: true } : notWhile(status),
  top: status === "running" ? { ok: true } : { ok: false, reason: "the container is not running" },
  "logs.export": { ok: true },
  "logs.clear": { ok: true },
  remove: { ok: true },
  purge: { ok: true },
  recreate: { ok: true },
  exec: status === "running" ? { ok: true } : { ok: false, reason: "the container is not running" },
  "network.connect": { ok: true },
  "network.disconnect": { ok: true },
  "backup.list": { ok: true },
  "image.check": { ok: true },
});
const ctr = (name, status, o = {}) => ({
  name, kind: o.kind ?? "app", origin: o.origin ?? "adopted", runtime: "docker", ref: { kind: "docker", docker: { name, id: o.id } }, installed: true, revision: 1, changed_at: Math.floor(Date.now() / 1000) - 5400, run_as: "", privileged: false,
  phase: status === "running" ? (o.health === "unhealthy" ? "degraded" : "running") : status === "exited" && o.exit ? "failed" : "stopped", ...(o.reason ? { reason: o.reason } : {}),
  native: { docker: { id: o.id, name, status, ...(o.health ? { health: o.health } : {}), exit_code: o.exit ?? 0, oom_killed: o.oom ?? false, restart_count: o.restarts ?? 0, restart: o.restart ?? "unless-stopped", image: o.image, image_id: "sha256:" + o.id.repeat(6).slice(0, 64), started_at: status === "running" ? new Date(Date.now() - 3 * 86400e3).toISOString() : "2026-12-14T22:41:07Z", ports: o.ports ?? [], mounts: o.mounts ?? [], networks: o.networks ?? ["bridge"], labels: o.labels ?? {} } },
  capabilities: { ops: ctrOps(status, o.restart ?? "unless-stopped"), read: { logs: { ok: true }, "logs.follow": { ok: true }, stats: status === "running" ? { ok: true } : { ok: false, reason: "the container is not running" } }, ext: ctrExt(status), panels: ["docker.top", "docker.logs", "docker.terminal"] },
  desired: { state: "running", policy: "observe" }, ports: (o.ports ?? []).map((p) => p.host_port).filter(Boolean), listening_ports: (o.ports ?? []).map((p) => p.host_port).filter(Boolean), target: o.target ?? "", depends_on: [],
});
SERVICES.push(
  ctr("uptime-kuma", "running", { id: "8e1f4c2a9b03", target: "n-edge-a", image: "louislam/uptime-kuma:1.23.15", health: "healthy", ports: [{ container_port: 3001, proto: "tcp", host_ip: "127.0.0.1", host_port: 3002 }], mounts: [{ type: "volume", source: "uptime-kuma", destination: "/app/data", rw: true }], labels: { "com.docker.compose.project": "monitoring", "com.docker.compose.service": "uptime-kuma", "org.opencontainers.image.version": "1.23.15" }, networks: ["monitoring_default"] }),
  ctr("minio", "exited", { id: "c47d0e9f1a26", target: "n-edge-b", image: "minio/minio:RELEASE.2024-11-07T00-52-20Z", exit: 137, oom: true, restarts: 4, restart: "on-failure:5", origin: "registered", reason: "exited with code 137 (OOM killed)", ports: [{ container_port: 9000, proto: "tcp", host_ip: "127.0.0.1", host_port: 9000 }, { container_port: 9001, proto: "tcp", host_ip: "127.0.0.1", host_port: 9001 }], mounts: [{ type: "bind", source: "/srv/minio/data", destination: "/data", rw: true }, { type: "bind", source: "/etc/minio/config.env", destination: "/etc/config.env", rw: false }], kind: "storage" }),
);
// compose 项目（接管的，文件可写）：成员照后端 ComposeNative；能力照后端——整组启停看成员状态，容器自身的扩展恒灰
const COMPOSE_SHOP = {
  project: "shop", working_dir: "/srv/shop", config_files: ["/srv/shop/compose.yaml"],
  members: [
    { service: "db", name: "shop-db-1", id: "1a2b3c4d5e6f", status: "running", health: "healthy", exit_code: 0, image: "postgres:16" },
    { service: "web", name: "shop-web-1", id: "2b3c4d5e6f7a", status: "running", health: "healthy", exit_code: 0, image: "nginx:1.27" },
    { service: "worker", name: "shop-worker-1", id: "3c4d5e6f7a8b", status: "running", exit_code: 0, image: "ghcr.io/acme/shop-worker:3.4.1" },
  ],
};
const ACT_ON_ONE = { ok: false, reason: "act on one container by adopting it" };
SERVICES.push({
  name: "shop", kind: "app", origin: "adopted", runtime: "docker", ref: { kind: "docker", docker: { name: "", id: "", project: "shop" } }, installed: true, revision: 4, changed_at: Math.floor(Date.now() / 1000) - 3 * 3600, run_as: "", privileged: false, phase: "running",
  native: { compose: COMPOSE_SHOP },
  capabilities: {
    ops: { start: { ok: false, reason: "every member is running" }, stop: { ok: true }, restart: { ok: true }, reload: { ok: false, reason: "a compose project has no reload" }, enable: { ok: false, reason: "the restart policy belongs to the compose file" }, disable: { ok: false, reason: "the restart policy belongs to the compose file" } },
    read: { logs: { ok: true }, "logs.follow": { ok: true }, stats: { ok: true } },
    ext: { "compose.show": { ok: true }, "compose.files": { ok: true }, "compose.rebuild": { ok: true }, pause: ACT_ON_ONE, kill: ACT_ON_ONE, exec: ACT_ON_ONE },
    panels: ["docker.compose"],
  },
  desired: { state: "running", policy: "observe" }, ports: [8080], depends_on: [],
});
const COMPOSE_V1 = "services:\n  db:\n    image: postgres:16\n  web:\n    image: nginx:1.27\n    ports:\n      - \"127.0.0.1:8080:80\"\n    depends_on: [db]\nvolumes:\n  pgdata: {}\n";
const COMPOSE_V2 = COMPOSE_V1.replace("    depends_on: [db]\n", "    depends_on: [db]\n  worker:\n    image: ghcr.io/acme/shop-worker:3.4.0\n    environment:\n      QUEUE: default\n    depends_on: [db]\n");
const COMPOSE_V3 = COMPOSE_V2.replace("shop-worker:3.4.0", "shop-worker:3.4.1").replace("      QUEUE: default\n", "      QUEUE: default\n      CONCURRENCY: \"8\"\n");
const sha = (text) => FP("c" + text.length + text.slice(-24));
const composeVersion = (revision, text, source, author, note, ago) => ({
  domain: "compose",
  target: "shop",
  revision,
  path: "/srv/shop/compose.yaml",
  sha256: sha(text),
  size: Buffer.byteLength(text, "utf8"),
  source,
  author,
  note,
  created_at: Math.floor(Date.now() / 1000) - ago,
  text,
});

function buildFixtureDiffPlan(domain, target, path, expectedRev, expectedSha, beforeText, afterText, extra = {}) {
  const beforeLines = beforeText ? beforeText.split("\n") : [];
  const afterLines = afterText ? afterText.split("\n") : [];
  const changed = beforeText !== afterText;
  const lines = [];
  let added = 0;
  let removed = 0;
  if (changed) {
    const n = beforeLines.length;
    const m = afterLines.length;
    const dp = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = beforeLines[i] === afterLines[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < n && j < m) {
      if (beforeLines[i] === afterLines[j]) {
        lines.push({ kind: "context", text: beforeLines[i] });
        i += 1;
        j += 1;
      } else if (dp[i + 1][j] >= dp[i][j + 1]) {
        lines.push({ kind: "del", text: beforeLines[i] });
        removed += 1;
        i += 1;
      } else {
        lines.push({ kind: "add", text: afterLines[j] });
        added += 1;
        j += 1;
      }
    }
    while (i < n) {
      lines.push({ kind: "del", text: beforeLines[i] });
      removed += 1;
      i += 1;
    }
    while (j < m) {
      lines.push({ kind: "add", text: afterLines[j] });
      added += 1;
      j += 1;
    }
  }
  const hunks = changed
    ? [{ old_start: 1, old_count: beforeLines.length, new_start: 1, new_count: afterLines.length, lines }]
    : [];
  const unified_diff = changed
    ? "--- v" + expectedRev + "\n+++ proposed\n" + lines.map((l) => (l.kind === "add" ? "+" : l.kind === "del" ? "-" : " ") + l.text).join("\n")
    : "";
  return {
    domain,
    target,
    ...(path ? { path } : {}),
    expected_revision: expectedRev,
    expected_sha256: expectedSha,
    proposed_sha256: FP(domain + target + afterText),
    changed,
    added,
    removed,
    unified_diff,
    hunks,
    risk_level: extra.risk_level ?? (changed ? "medium" : "low"),
    issues: extra.issues ?? [],
    ...(extra.redacted_lines ? { redacted_lines: extra.redacted_lines } : {}),
    ...(extra.truncated ? { truncated: true } : {}),
    stateless: true,
  };
}
const BACKUPS = [
  { archive: "uptime-kuma-20261215-030000.tar.gz", size: 48_213_504, created_at: Math.floor(Date.now() / 1000) - 20 * 3600, container: "uptime-kuma", image: "louislam/uptime-kuma:1.23.15", mounts: ["/app/data"] },
  { archive: "uptime-kuma-20261214-030000.tar.gz", size: 47_901_184, created_at: Math.floor(Date.now() / 1000) - 44 * 3600, container: "uptime-kuma", image: "louislam/uptime-kuma:1.23.15", mounts: ["/app/data"] },
  { archive: "uptime-kuma-20261201-030000.tar.gz", size: 39_845_888, created_at: Math.floor(Date.now() / 1000) - 14 * 86400, container: "uptime-kuma", image: "louislam/uptime-kuma:1.23.13", mounts: ["/app/data"] },
];
// 内置模板：与后端 control/domain/service/templates.go 同样的三份
const tpl = (id, description, image, port, mount, command) => ({ id, description, spec: { name: "", kind: "container", description: "", runtime: { kind: "docker", docker: { container: "", id: "", restart: "unless-stopped", image, ...(command ? { command } : {}), ports: [port], mounts: [mount] } }, monitor: { paths: [], ports: [], external_deps: [] }, desired: { state: "running", policy: "report" }, depends_on: [] } });
const TEMPLATES = [
  tpl("nginx", "static web site: nginx serving the service's html directory on port 8080", "nginx:1.27", { container: 80, host: 8080, proto: "tcp" }, { type: "bind", source: "html", target: "/usr/share/nginx/html", read_only: true }),
  tpl("redis", "redis 7 for local clients (127.0.0.1:6379), append-only data in the service's data directory", "redis:7", { container: 6379, host: 6379, proto: "tcp", host_ip: "127.0.0.1" }, { type: "bind", source: "data", target: "/data" }, ["redis-server", "--appendonly", "yes"]),
  tpl("registry", "private image registry (127.0.0.1:5000), images in the service's data directory", "registry:2", { container: 5000, host: 5000, proto: "tcp", host_ip: "127.0.0.1" }, { type: "bind", source: "data", target: "/var/lib/registry" }),
];
const DISK = {
  images: { count: 23, active: 11, size: 9_870_000_000, reclaimable: 3_410_000_000 },
  containers: { count: 14, active: 11, size: 412_000_000, reclaimable: 38_000_000 },
  volumes: { count: 9, active: 7, size: 6_120_000_000, reclaimable: 820_000_000 },
  build_cache: { count: 61, active: 0, size: 2_240_000_000, reclaimable: 2_240_000_000 },
};
// 网络与卷的清单（runtime.docker.inventory）：users 是正在用它的容器名（卷含已停止的）；引擎自带的网络 builtin
const NET = (id, name, extra = {}) => ({ id, name, driver: "bridge", scope: "local", internal: false, builtin: false, created_at: 0, labels: {}, options: {}, subnets: [], users: [], ...extra });
const VOL = (name, extra = {}) => ({ name, driver: "local", scope: "local", mountpoint: "/var/lib/docker/volumes/" + name + "/_data", created_at: 0, labels: {}, options: {}, users: [], ...extra });
const inventoryData = () => {
  const at = Math.floor(Date.now() / 1000);
  return {
    images: [],
    networks: [
      NET("3f1c9a2b7d40", "bridge", { builtin: true, subnets: [{ subnet: "172.17.0.0/16", gateway: "172.17.0.1" }], users: ["watchtower"], created_at: at - 120 * 86400, options: { "com.docker.network.bridge.default_bridge": "true" } }),
      NET("9b2e4d6f1a85", "host", { builtin: true, driver: "host", created_at: at - 120 * 86400 }),
      NET("c7d1e0a93b52", "none", { builtin: true, driver: "null", created_at: at - 120 * 86400 }),
      NET("5a8f2c1e6d93", "shop_default", { subnets: [{ subnet: "172.20.0.0/16", gateway: "172.20.0.1" }], users: ["shop-db-1", "shop-web-1", "shop-worker-1"], created_at: at - 9 * 86400, labels: { "com.docker.compose.project": "shop", "com.docker.compose.network": "default" } }),
      NET("e41b7c90d2a6", "monitoring", { driver: "overlay", scope: "swarm", internal: true, subnets: [{ subnet: "10.0.3.0/24", gateway: "10.0.3.1" }], created_at: at - 3 * 86400 }),
      NET("0d6a3f8b5e17", "scratch-net", { subnets: [{ subnet: "172.22.0.0/16", gateway: "172.22.0.1" }], created_at: at - 5 * 3600, labels: { owner: "li" } }),
      NET("b8c20e5a7f34", "legacy-backend", { subnets: [{ subnet: "172.23.0.0/16", gateway: "172.23.0.1" }] }),
    ],
    volumes: [
      VOL("shop_pgdata", { users: ["shop-db-1"], created_at: at - 9 * 86400, labels: { "com.docker.compose.project": "shop", "com.docker.compose.volume": "pgdata" } }),
      VOL("registry-data", { users: ["registry"], created_at: at - 40 * 86400 }),
      VOL("grafana-storage", { users: ["grafana", "grafana-old"], created_at: at - 20 * 86400, labels: { team: "ops" } }),
      VOL("tmp-import", { created_at: at - 2 * 3600 }),
      VOL("0f3a9c71e2d84b65a9d0c3e1f7b2486a5c0d9e7f1a3b5c7d9e0f2a4b6c8d0e1f", { driver: "local" }),
    ],
  };
};
SERVICES.forEach(foldOrigin);
// 工作负载（运行时 kube）：能力照后端 kube.Describe——start 只在副本数为 0 时、stop 在有副本时；有 HPA 的和 DaemonSet 不能启动、停止或缩放；rollout.undo 只限 Deployment
const kubeCaps = (k) => {
  const fixed = k.kind === "daemonset" ? "a DaemonSet has no replica count to set" : k.hpa ? "the replicas are managed by the HPA " + k.hpa : "";
  const refuse = (ok, why) => (fixed ? { ok: false, reason: fixed } : ok ? { ok: true } : { ok: false, reason: why });
  return {
    ops: { start: refuse(k.replicas === 0, "the workload already has " + k.replicas + " replicas"), stop: refuse(k.replicas > 0, "the workload has no replicas"), restart: k.replicas > 0 ? { ok: true } : { ok: false, reason: "the workload has no replicas" },
      reload: { ok: false, reason: "a workload has no reload" }, enable: { ok: false, reason: "a workload has no boot policy" }, disable: { ok: false, reason: "a workload has no boot policy" } },
    read: { logs: { ok: true }, "logs.follow": { ok: true }, stats: k.replicas > 0 ? { ok: true } : { ok: false, reason: "the workload has no running pods" } },
    ext: { scale: fixed ? { ok: false, reason: fixed } : { ok: true }, pods: { ok: true }, related: { ok: true }, hpa: k.hpa ? { ok: true } : { ok: false, reason: "the workload has no HPA" }, history: { ok: true }, "rollout.undo": k.kind === "deployment" ? { ok: true } : { ok: false, reason: "only a Deployment can be rolled back" } },
    panels: ["kube.pods", "kube.related", "kube.hpa", "kube.history"],
  };
};
const kubePod = (name, i, o = {}) => ({ name, phase: o.phase ?? "Running", node: o.node ?? "node-" + (1 + (i % 3)), ip: o.phase === "Pending" ? "" : "10.42." + (i % 3) + "." + (20 + i), ready: o.ready ?? true, restarts: o.restarts ?? 0, ...(o.waiting ? { waiting: o.waiting } : {}), started_at: o.phase === "Pending" ? "0001-01-01T00:00:00Z" : new Date(Date.now() - (2 + i) * 3600e3).toISOString() });
const kube = (name, o = {}) => {
  const k = { uid: o.uid ?? "7c1d9e52-" + name + "-4b1e-9a3f-0c2d8e6f1a7b", namespace: o.ns ?? "shop", kind: o.kind ?? "deployment", name, replicas: o.replicas ?? 3, ready: o.ready ?? o.replicas ?? 3, updated: o.updated ?? o.replicas ?? 3, available: o.ready ?? o.replicas ?? 3, generation: o.generation ?? 12, observed_generation: o.generation ?? 12, images: o.images ?? ["registry.example.com/shop/" + name + ":2.8.1"], selector: "app=" + name, pods: o.pods, ...(o.hpa ? { hpa: o.hpa } : {}), ...(o.managedBy ? { managed_by: o.managedBy } : {}), helm: o.helm ?? false, labels: { app: name, "app.kubernetes.io/part-of": "shop" } };
  const phase = k.replicas === 0 ? "stopped" : k.ready < k.replicas ? "degraded" : "running";
  return {
    name, kind: o.svcKind ?? "app", origin: o.origin ?? "adopted", runtime: "kube", ref: { kind: "kube", kube: { namespace: k.namespace, kind: k.kind, name, uid: k.uid, replicas: Math.max(1, k.replicas) } }, installed: true, revision: 1, changed_at: Math.floor(Date.now() / 1000) - 600, run_as: "", privileged: false, phase,
    ...(phase === "degraded" ? { reason: k.ready + " of " + k.replicas + " replicas are ready" } : {}), native: { kube: k }, capabilities: kubeCaps(k),
    desired: { state: "running", policy: "observe" }, ports: [], depends_on: [],
  };
};
SERVICES.push(
  kube("storefront", { replicas: 3, pods: ["storefront-6d8f7c9b5-4kx2p", "storefront-6d8f7c9b5-9tq7m", "storefront-6d8f7c9b5-zl5c8"].map((n, i) => kubePod(n, i)) }),
  kube("orders-api", { ns: "shop", replicas: 5, ready: 4, updated: 5, generation: 31, hpa: "orders-api", helm: true, images: ["registry.example.com/shop/orders-api:5.2.0", "registry.example.com/shop/otel-sidecar:0.9.1"], pods: [0, 1, 2, 3, 4].map((i) => kubePod("orders-api-7b9c5d6f8-" + "m2k9x7q4w"[i] + "h" + i, i, i === 4 ? { ready: false, restarts: 6, waiting: "CrashLoopBackOff" } : {})) }),
  kube("ledger", { ns: "finance", kind: "statefulset", replicas: 3, managedBy: "argocd", origin: "registered", svcKind: "database", images: ["registry.example.com/finance/ledger:1.14.0"], pods: [0, 1, 2].map((i) => kubePod("ledger-" + i, i)) }),
  kube("log-shipper", { ns: "kube-system", kind: "daemonset", replicas: 3, svcKind: "agent", images: ["fluent/fluent-bit:3.2"], pods: [0, 1, 2].map((i) => kubePod("log-shipper-" + "xk7nq"[i] + "2f9", i)) }),
);
SERVICES.slice(-4).forEach(foldOrigin);
const KUBE_RELATED = { services: [{ name: "storefront", detail: "ClusterIP 10.43.18.7 · 80/tcp → 8080" }], ingresses: [{ name: "storefront", detail: "shop.example.com → storefront:80 (tls)" }], config_maps: [{ name: "storefront-config", detail: "3 keys" }], secrets: [{ name: "storefront-tls", detail: "kubernetes.io/tls" }] };
const KUBE_REVISIONS = [7, 6, 5, 4].map((revision, i) => ({ revision, images: ["registry.example.com/shop/storefront:2.8." + (1 - i < 0 ? 0 : 1 - i) + (i > 1 ? "-rc" + (4 - i) : "")], created: new Date(Date.now() - (i * 5 + 1) * 86400e3).toISOString(), current: i === 0 }));
class Refusal extends Error {
  constructor(status, code, text, requestId = "") {
    super(text.key);
    this.status = status;
    this.code = code;
    this.text = text;
    this.requestId = requestId;
  }
}
const wireText = (key, args) => (args ? { key, args } : { key });
const RUNTIMES = { systemd: { state: "ready", version: "255", endpoint: "system bus" }, docker: { state: "ready", version: "27.3.1", endpoint: "unix:///run/docker.sock" }, kube: { state: "ready", version: "v1.31.4", endpoint: "https://10.43.0.1:6443" } };
const procCandidate = (p, blocked) => ({ source: "process", ref: { kind: "" }, process: { process: { pid: p.pid, start: p.start }, ...Object.fromEntries(Object.entries(p).filter(([k]) => !["pid", "start"].includes(k))) }, summary: wireText("result.candidate.summary.process", { exe: p.exe, user: p.user, pid: String(p.pid) }), ...(blocked ? { blocked } : {}) });
const CANDIDATES = [
  { source: "unit", ref: { kind: "systemd", systemd: { unit: "grafana-server.service" } }, summary: wireText("result.candidate.summary.unit", { active: "active", sub: "running", file: "enabled" }) },
  { source: "unit", ref: { kind: "systemd", systemd: { unit: "caddy.service" } }, summary: wireText("result.candidate.summary.unit", { active: "inactive", sub: "dead", file: "disabled" }) },
  { source: "unit", ref: { kind: "systemd", systemd: { unit: "node-exporter.service" } }, summary: wireText("result.candidate.summary.unit", { active: "active", sub: "running", file: "enabled" }) },
  { source: "unit", ref: { kind: "systemd", systemd: { unit: "airctl-ctl.service" } }, summary: wireText("result.candidate.summary.unit", { active: "active", sub: "running", file: "enabled" }), blocked: wireText("result.candidate.blocked.own_unit") },
  { source: "container", ref: { kind: "docker", docker: { name: "watchtower", id: "5a0b7c3d2e19" } }, summary: wireText("result.candidate.summary.container", { state: "running", image: "containrrr/watchtower" }) },
  { source: "container", ref: { kind: "docker", docker: { name: "registry", id: "9d2c1b0a8f47" } }, summary: wireText("result.candidate.summary.container", { state: "exited", image: "registry:2" }) },
  { source: "workload", ref: { kind: "kube", kube: { namespace: "shop", kind: "deployment", name: "checkout", uid: "a41b7d20-checkout-4c7e-8e21-5f60b3d19c88", replicas: 2 } }, summary: wireText("result.candidate.summary.workload", { kind: "deployment", namespace: "shop", name: "checkout", ready: "2", replicas: "2", images: "registry.example.com/shop/checkout:3.1.0" }) },
  { source: "workload", ref: { kind: "kube", kube: { namespace: "finance", kind: "statefulset", name: "ledger-replica", uid: "e90c3f11-ledger-replica-47aa-9d02-71c8a5e4b6f0", replicas: 2 } }, summary: wireText("result.candidate.summary.workload", { kind: "statefulset", namespace: "finance", name: "ledger-replica", ready: "2", replicas: "2", images: "" }), observed: wireText("result.candidate.observed.argo", { annotation: "argocd.argoproj.io/tracking-id" }) },
  { source: "workload", ref: { kind: "kube", kube: { namespace: "monitoring", kind: "daemonset", name: "node-exporter", uid: "5b8e2a77-node-exporter-4e90-b3d4-2c1f0a9e8d65", replicas: 0 } }, summary: wireText("result.candidate.summary.workload", { kind: "daemonset", namespace: "monitoring", name: "node-exporter", ready: "3", replicas: "3", images: "" }) },
  procCandidate({ pid: 4242, start: 91338201, user: "deploy", group: "deploy", uid: 1001, gid: 1001, exe: "/usr/bin/node", argv: ["node", "server.js", "--port", "3000"], cwd: "/srv/airctl/services/server/api-worker", age_sec: 93784, cgroup: "/user.slice/user-1001.slice/session-12.scope", tree: [4243, 4250], ports: [3000], stdout: "/var/log/api-worker.log", stderr: "/var/log/api-worker.log", env_names: ["API_URL", "AWS_SECRET_ACCESS_KEY", "HOME", "NODE_ENV", "PORT", "TZ"] }),
  procCandidate({ pid: 3011, start: 80211457, user: "app", group: "app", uid: 1004, gid: 1004, exe: "/usr/bin/python3", argv: ["python3", "worker.py"], cwd: "/home/app/jobs", age_sec: 604800, cgroup: "/system.slice/pm2-app.service", tree: [], ports: [], stdout: "/dev/null", stderr: "/dev/null", env_names: ["HOME", "PATH"] }, wireText("result.candidate.blocked.managed", { manager: "pm2" })),
];
const LOG_TEXT = [
  "GET /api/v1/orders 200 12ms", "GET /healthz 200 0ms", "POST /api/v1/orders 201 38ms", "cache hit ratio 0.94 (window 60s)", "WARN slow query: SELECT * FROM orders WHERE customer_id = $1 (412ms)",
  "GET /api/v1/customers/7781 200 9ms", "worker pool: 8 busy / 16 idle", "ERROR upstream payments timed out after 5s (attempt 2/3)", "GET /static/app.4f2a.js 304 1ms", "session store: 1284 active",
  "POST /api/v1/login 200 64ms", "GET /api/v1/orders?page=2 200 15ms", "reloaded TLS certificate for aircreach.dev", "GET /metrics 200 3ms",
];
const logLine = (i) => ({ at: Math.floor(Date.now() / 1000) - (600 - i) * 2, text: LOG_TEXT[(i * 5) % LOG_TEXT.length] });


const makeNodeTelemetrySeries = (nodeId, sinceSec = 0) => {
  const now = Math.floor(Date.now() / 1000);
  const span = sinceSec > 0 ? Math.max(900, now - sinceSec) : 900;
  const count = 36;
  const step = Math.max(15, Math.floor(span / count));
  const seed = nodeId === "hub-1" ? 0 : nodeId === "n-edge-a" ? 1.7 : 3.2;
  const baseCpu = nodeId === "hub-1" ? 34 : nodeId === "n-edge-a" ? 56 : 18;
  const baseMem = nodeId === "hub-1" ? 54 : nodeId === "n-edge-a" ? 68 : 41;
  const baseDisk = nodeId === "hub-1" ? 48 : nodeId === "n-edge-a" ? 62 : 71;
  const memTotal = 16 * 1024 ** 3;
  const diskTotal = 250 * 1024 ** 3;
  return Array.from({ length: count }, (_, i) => {
    const ts = now - (count - 1 - i) * step;
    const wave = Math.sin(i / 4 + seed) * 11 + Math.cos(i / 7 + seed) * 5;
    const cpu = Math.max(6, Math.min(92, baseCpu + wave));
    const memPct = Math.max(20, Math.min(90, baseMem + Math.sin(i / 6 + seed) * 4));
    const rx = Math.round((2.4 + Math.max(0, Math.sin(i / 3 + seed)) * 3.2) * 1024 * 1024);
    const tx = Math.round((1.1 + Math.max(0, Math.cos(i / 4 + seed)) * 1.9) * 1024 * 1024);
    return {
      node_id: nodeId,
      ts,
      cpu_percent: Number(cpu.toFixed(1)),
      load1: Number((cpu / 28).toFixed(2)),
      load5: Number((cpu / 30).toFixed(2)),
      load15: Number((cpu / 32).toFixed(2)),
      mem_used_bytes: Math.round((memPct / 100) * memTotal),
      mem_total_bytes: memTotal,
      swap_used_bytes: 0,
      swap_total_bytes: 2 * 1024 ** 3,
      disk_used_bytes: Math.round((baseDisk / 100) * diskTotal),
      disk_total_bytes: diskTotal,
      net_rx_bps: rx,
      net_tx_bps: tx,
      net_rx_total_bytes: rx * 3600,
      net_tx_total_bytes: tx * 3600,
      uptime_sec: 86400 * 14 + i * step,
    };
  });
};

const NODE_FIXTURE_NODES = () => {
  const now = Math.floor(Date.now() / 1000);
  return [
    { id: "hub-1", name: "tokyo-hub", labels: { role: "hub", region: "tyo" }, status: "online", cert_fp: "aa".repeat(32), joined_at: 1700000000, last_seen: now - 12, applied_generation: 4, pending_generation: 4, inventory_as_of: now - 12, inventory_stale: false, capabilities: ["docker", "restore"] },
    { id: "n-edge-a", name: "edge-osaka", labels: { role: "edge", region: "osa" }, status: "online", cert_fp: "bb".repeat(32), joined_at: 1710000000, last_seen: now - 40, applied_generation: 3, pending_generation: 4, inventory_as_of: now - 40, inventory_stale: false, capabilities: ["docker"] },
    { id: "n-edge-b", name: "edge-fukuoka", labels: { role: "edge" }, status: "offline", cert_fp: "cc".repeat(32), joined_at: 1720000000, last_seen: now - 4000, applied_generation: 2, pending_generation: 2, inventory_as_of: now - 4000, inventory_stale: true, capabilities: ["docker"] },
    { id: "n-join", name: "joining-host", labels: {}, status: "joining", cert_fp: "", joined_at: now - 60, last_seen: 0, applied_generation: 0, pending_generation: 0, inventory_as_of: 0, inventory_stale: false, capabilities: [] },
  ];
};
const NODE_FIXTURE_TOKENS = () => {
  const now = Math.floor(Date.now() / 1000);
  return [
    { id: "tok-1", kind: "reusable", label: "现场登记", expires_at: now + 86400 * 3, uses_left: 5, created_by: "zhu", created_at: now - 3600, revoked_at: 0 },
    { id: "tok-2", kind: "once", label: "一次性", expires_at: now + 3600, uses_left: 1, created_by: "zhu", created_at: now - 600, revoked_at: 0 },
  ];
};
const NODE_FIXTURE_SYNCS = () => {
  const now = Math.floor(Date.now() / 1000);
  return [
    { id: "sync-1", source_node_id: "hub-1", targets: ["n-edge-a"], objects: [{ kind: "service", name: "web" }], conflict: "reject", phase: "succeeded", error: "", created_by: "zhu", created_at: now - 7200, updated_at: now - 7000, payload_sha256: "aa".repeat(32), target_results: [{ node_id: "n-edge-a", phase: "applied", error: "", updated_at: now - 7000 }] },
    { id: "sync-2", source_node_id: "hub-1", targets: ["n-edge-b"], objects: [{ kind: "service", name: "api" }], conflict: "source_wins", phase: "committing", error: "", created_by: "zhu", created_at: now - 600, updated_at: now - 60, payload_sha256: "bb".repeat(32), target_results: [{ node_id: "n-edge-b", phase: "staged", error: "", updated_at: now - 60 }] },
  ];
};
const NODE_FIXTURE_RESTORES = () => {
  const now = Math.floor(Date.now() / 1000);
  return [
    { id: "rst-1", source_node_id: "hub-1", target_node_id: "hub-1", service_name: "web", archive: "web-2026-03-01.tgz", content_sha256: "deadbeef", remaps: [{ run_as_user: "1000", run_as_group: "1000", path_from: "/srv/web", path_to: "/data/web", port_from: 80, port_to: 8080 }], phase: "committing", error: "", created_by: "zhu", created_at: now - 900, updated_at: now - 100, target_results: [{ node_id: "hub-1", phase: "staged", error: "", updated_at: now - 100 }] },
    { id: "rst-2", source_node_id: "n-edge-a", target_node_id: "n-edge-b", service_name: "api", archive: "api-1.tgz", content_sha256: "cafebabe", remaps: [{ run_as_user: "app", run_as_group: "app", path_from: "", path_to: "", port_from: 0, port_to: 0 }], phase: "cancelled", error: "", created_by: "zhu", created_at: now - 86400, updated_at: now - 80000, target_results: [{ node_id: "n-edge-b", phase: "staged", error: "confirm refused", updated_at: now - 80000 }] },
  ];
};

/** 构建所用契约的指纹（src/contract/contract.ts） */
export const CONTRACT_FINGERPRINT = /export const fingerprint = "([0-9a-f]{64})";/.exec(readFileSync(new URL("../src/contract/contract.ts", import.meta.url), "utf8"))[1];

/** GET /api/contract 的替身：默认与网页一致；给别的指纹时模拟“控制服务已升级、页面是旧的” */
export function createContractFixture(fingerprint = CONTRACT_FINGERPRINT) {
  return (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: { fingerprint, contract: {} }, authz_revision: 0 }) });
}

/**
 * GET /api/events（SSE）的替身：请求挂着不应答，页面的 EventSource 一直处于“正在连接”，没有事件也不触发重连提示。
 * （Playwright 的 route.fulfill 只能一次给完整个响应，给了流就会立刻结束、浏览器反复重连。）
 */
export function createEventsFixture() {
  return () => {};
}

/**
 * GET /api/nodes/telemetry/stream（SSE）的替身服务器：Playwright 的 route.fulfill 只能一次给完整响应，流一结束 EventSource 就会触发错误并重连；
 * 这里起一个本机 HTTP 服务保持连接不断开，按后端 serveSSE 的格式先发 ": open" 注释，再推一轮各节点 NodeTelemetrySnapshot（event: telemetry），
 * 之后每 15 秒发一行 ": keep-alive" 注释。调用方用 route.continue({ url }) 把页面的同源请求转给它，并在结束时 close()。
 */
export function startTelemetryStreamFixture(nodeIds = ["hub-1", "n-edge-a", "n-edge-b"]) {
  const clients = new Set();
  const server = createServer((req, res) => {
    res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "access-control-allow-origin": req.headers.origin || "*", "access-control-allow-credentials": "true" });
    res.write(": open\n\n");
    for (const id of nodeIds) {
      const series = makeNodeTelemetrySeries(id);
      res.write("event: telemetry\ndata: " + JSON.stringify({ ...series[series.length - 1], online: true }) + "\n\n");
    }
    const timer = setInterval(() => res.write(": keep-alive\n\n"), 15000);
    clients.add(res);
    res.on("close", () => {
      clearInterval(timer);
      clients.delete(res);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({
        url: "http://127.0.0.1:" + port + "/api/nodes/telemetry/stream",
        close: () =>
          new Promise((done) => {
            for (const res of clients) res.destroy();
            server.close(() => done());
          }),
      });
    });
  });
}

/** 契约头对不上时控制服务的应答（409 AIR-CONTRACT，dispatch 的原文） */
export function contractMismatchFixture(theirs) {
  return (route) => route.fulfill({ status: 409, contentType: "application/json", body: JSON.stringify({ error: { code: "AIR-CONTRACT", text: { key: "err.detail.contract_mismatch", args: { console: CONTRACT_FINGERPRINT, service: theirs } }, request_id: "r-c0n7" }, authz_revision: 42 }) });
}

/**
 * 网页会话通道（/api/session/channel，子协议 airctl.session）的替身，给 Playwright 的 routeWebSocket 用：
 * 第一条必须是带 critical 确认令牌和契约指纹的 service.ext.docker.exec 请求（否则按后端回 AIR-INVALID / AIR-CONTRACT 并以 1000 关闭）；
 * 之后像容器里的 /bin/sh：回显输入、回车执行几条命令（ls、ps、uname -a、df -h，其余 not found），exit 结束（ended exited）。
 */
/** 全屏程序：输入命令名就回放用 tmux 录下的真实输出（src/primitive/terminal/fixtures，单元测试用的同一批） */
const TERMINAL_APPS = Object.fromEntries(
  ["vim:vim-edit", "htop:htop", "top:top", "less:less-page"].map((p) => {
    const [cmd, file] = p.split(":");
    return [cmd, JSON.parse(readFileSync(new URL("../src/primitive/terminal/fixtures/" + file + ".json", import.meta.url), "utf8")).data];
  }),
);

export function createTerminalSocketFixture() {
  return (ws) => {
    const enc = (s) => Buffer.from(s, "utf8").toString("base64");
    const frame = (result, more = true) => ws.send(JSON.stringify({ id: "1", ok: true, more, result, request_id: "r-exec", authz_revision: 42 }));
    const out = (s) => frame({ data: enc(s), stderr: false });
    const prompt = () => out("\x1b[1;32mroot@8e1f4c2a9b03\x1b[0m:\x1b[1;34m/app\x1b[0m# ");
    const OUTPUT = {
      ls: "\x1b[1;34mdata\x1b[0m  \x1b[1;34mdb\x1b[0m  \x1b[1;34mnode_modules\x1b[0m  package.json  \x1b[1;32mserver.js\x1b[0m  \x1b[1;34msrc\x1b[0m\r\n",
      ps: "  PID USER     TIME  COMMAND\r\n    1 node     0:42 node server/server.js\r\n   27 node     0:03 /usr/bin/dumb-init -- extra/healthcheck\r\n   88 root     0:00 /bin/sh\r\n   93 root     0:00 ps\r\n",
      "uname -a": "Linux 8e1f4c2a9b03 6.8.0-49-generic #49-Ubuntu SMP x86_64 GNU/Linux\r\n",
      "df -h": "Filesystem      Size  Used Avail Use% Mounted on\r\noverlay          98G   41G   53G  \x1b[33m44%\x1b[0m /\r\n/dev/sda1        98G   41G   53G  \x1b[33m44%\x1b[0m /app/data\r\n",
    };
    let started = false;
    let line = "";
    ws.onMessage((raw) => {
      const msg = JSON.parse(String(raw));
      if (!started) {
        started = true;
        const bad = msg.op !== "service.ext.docker.exec" ? ["AIR-INVALID", { key: "err.detail.session_channel_op", args: { op: msg.op } }] : msg.confirm !== "critical:service.ext.docker.exec" ? ["AIR-INVALID", { key: "err.detail.confirm_required", args: { op: "service.ext.docker.exec", tier: "critical", confirm: msg.confirm ?? "" } }] : msg.contract !== CONTRACT_FINGERPRINT ? ["AIR-CONTRACT", { key: "err.detail.contract_mismatch", args: { console: msg.contract ?? "", service: CONTRACT_FINGERPRINT } }] : null;
        if (bad) {
          ws.send(JSON.stringify({ id: "1", ok: false, more: false, error: { code: bad[0], text: bad[1] }, request_id: "r-exec" }));
          return ws.close({ code: 1000 });
        }
        frame({ container: "8e1f4c2a9b03d7a1" });
        out("\x1b[2mUptime Kuma 1.23.15 · node v18.20.5 · " + msg.params.cols + "×" + msg.params.rows + "\x1b[0m\r\n");
        return prompt();
      }
      if (msg.op !== "session.input" || !msg.params.data) return;
      for (const ch of Buffer.from(msg.params.data, "base64").toString("utf8")) {
        if (ch === "\r") {
          const cmd = line.trim();
          line = "";
          if (cmd === "exit") {
            out("\r\nexit\r\n");
            frame({ container: "8e1f4c2a9b03d7a1", ended: "exited", exit: 0, bytes_in: 64, bytes_out: 2048 }, false);
            return ws.close({ code: 1000 });
          }
          if (TERMINAL_APPS[cmd]) {
            out("\r\n" + TERMINAL_APPS[cmd]);
            return;
          }
          out("\r\n" + (cmd ? OUTPUT[cmd] ?? "sh: " + cmd + ": not found\r\n" : ""));
          prompt();
        } else if (ch === "\x7f") {
          if (line) out("\b \b");
          line = line.slice(0, -1);
        } else {
          line += ch;
          out(ch);
        }
      }
    });
  };
}

export function createControlFixtures({ theme = "dark", admin = false, gateway = "running", podman = false, imageUpdate = false, composeRace = false } = {}) {
  let composeVersions = [composeVersion(1, COMPOSE_V1, "import", "airctl", "接管时导入", 9 * 86400), composeVersion(2, COMPOSE_V2, "set", "zhu", "加 worker", 3 * 86400), composeVersion(3, COMPOSE_V3, "set", "li", "worker 升到 3.4.1，并发 8", 5 * 3600)];
  let raced = false;
  let inventory = inventoryData();
  let backups = BACKUPS.map((b) => ({ ...b }));
  let channelCerts = CHANNEL_CERTS.map((c) => ({ ...c }));
  const gatewaySites = GATEWAY_SITES.map((s) => ({ ...s }));
  const nowSec = Math.floor(Date.now() / 1000);
  let unitVersions = [
    {
      domain: "systemd_unit",
      target: "api",
      revision: 1,
      path: "airctl-api.service",
      sha256: FP("unit-v1"),
      size: 214,
      source: "apply",
      author: "airctl",
      note: "初始化托管服务 drop-in",
      created_at: nowSec - 7 * 86400,
      text: "# 由 AirCreach 生成，请勿手改\n[Service]\nUser=api\nGroup=api\nNoNewPrivileges=yes\nProtectSystem=strict\nRestart=on-failure\nRestartSec=3\n",
    },
    {
      domain: "systemd_unit",
      target: "api",
      revision: 2,
      path: "airctl-api.service",
      sha256: FP("unit-v2"),
      size: 256,
      source: "apply",
      author: "zhu",
      note: "延长重启退避至 5s 并补充可写数据目录",
      created_at: nowSec - 2 * 3600,
      text: "# 由 AirCreach 生成，请勿手改\n[Service]\nUser=api\nGroup=api\nNoNewPrivileges=yes\nProtectSystem=strict\nProtectHome=yes\nPrivateTmp=yes\nReadWritePaths=/srv/api/data\nRestart=on-failure\nRestartSec=5\n",
    },
  ];
  const GW_V1 = "aircreach.dev, www.aircreach.dev {\n  tls /var/lib/airctl/place/aircreach.dev/g2\n  handle / { reverse_proxy console }\n}\n";
  const GW_V2 = "aircreach.dev, www.aircreach.dev {\n  tls /var/lib/airctl/place/aircreach.dev/g3\n  handle / { reverse_proxy console }\n  handle /grafana { reverse_proxy 127.0.0.1:3000 }\n}\n\napi.aircreach.dev {\n  tls /var/lib/airctl/place/api/g1\n  handle / { reverse_proxy unix:/run/api/api.sock }\n}\n";
  let gatewayVersions = [
    {
      domain: "gateway",
      target: "gateway",
      revision: 1,
      sha256: FP("gw-v1"),
      size: Buffer.byteLength(GW_V1, "utf8"),
      source: "apply",
      author: "airctl",
      note: "初始网关上线",
      created_at: nowSec - 10 * 86400,
      text: GW_V1,
    },
    {
      domain: "gateway",
      target: "gateway",
      revision: 2,
      sha256: FP("gw-v2"),
      size: Buffer.byteLength(GW_V2, "utf8"),
      source: "apply",
      author: "zhu",
      note: "接入 Grafana 路由与 api.aircreach.dev 站点",
      created_at: nowSec - 4 * 3600,
      text: GW_V2,
    },
  ];
  const renderGatewaySites = (sites) =>
    sites
      .map((s) => s.hosts.join(", ") + " {\n  tls " + (s.cert ? "/var/lib/airctl/place/" + s.cert + "/g3" : "acme-http-01") + "\n" + s.routes.map((r) => "  handle " + r.path + " { reverse_proxy " + r.upstream + " }").join("\n") + "\n}")
      .join("\n\n") + "\n";
  const values = { "ui.theme": theme };
  let revision = 1;
  let unreadIds = new Set([1, 2, 3]);
  // 通知时间相对当前时刻偏移（秒）：分别约 2 分钟、18 分钟、1 小时、3 小时前，模拟数据始终新鲜
  const NOTIFY_AGE_SEC = [120, 18 * 60, 64 * 60, 3 * 3600];
  const notes = [
    { id: 1, topic: "cert.renewal_failed", severity: "warning", subject: "aircreach.dev", title: { key: "notify.cert.renewal_failed.title", args: { name: "aircreach.dev" } }, body: { key: "notify.cert.renewal_failed.body", args: { error: "acme: rate limited", not_after: "2026-12-24T08:00:00Z", next: "2026-12-16T08:00:00Z" } }, count: 2 },
    { id: 2, topic: "service.drifted", severity: "error", subject: "nginx", title: { key: "notify.service.drifted.title", args: { service: "nginx" } }, body: { key: "notify.service.drifted.body", args: { drift: "phase failed, desired running" } }, count: 3 },
    { id: 3, topic: "access.template_changed", severity: "info", subject: "member", title: { key: "notify.access.template_changed.title", args: { role: "member" } }, body: { key: "notify.access.template_changed.body", args: { role: "member", version: "4", added: "service.logs", dropped: "service.restart", digest: "7d0e5b21c4a9" } }, count: 1 },
    { id: 4, topic: "monitor.world_writable", severity: "warning", subject: "/srv/airctl/services/web/uploads", title: { key: "notify.monitor.world_writable.title", args: { subject: "/srv/airctl/services/web/uploads" } }, body: { key: "notify.monitor.finding.body", args: { detail: "mode 0777: anyone on the host can write here" } }, count: 1 },
  ];
  const handlers = {
    "access.capabilities": () => ({
      authz_revision: 42,
      caller: { account: "zhu", roles: ["member", "ops"] },
      web_read_only: false,
      ops: {
        "system.status": allow(), "system.health": allow(), "node.list": allow(), "node.show": allow(), "node.telemetry.latest": allow(), "node.telemetry.series": allow(), "node.hub.status": allow(), "node.hub.enable": allow("write", "standard"), "node.hub.disable": allow("write", "critical"), "node.token.list": allow(), "node.token.create": allow("write", "standard"), "node.token.revoke": allow("write", "critical"), "node.enroll": allow("write", "standard"), "node.rename": allow("write", "standard"), "node.labels.set": allow("write", "standard"), "node.leave": allow("write", "critical"), "node.revoke": allow("write", "critical"), "node.desired.get": allow(), "node.desired.submit": allow("write", "standard"), "node.sync.list": allow(), "node.sync.show": allow(), "node.sync.create": allow("write", "standard"), "node.sync.cancel": allow("write", "standard"), "node.restore.list": allow(), "node.restore.show": allow(), "node.restore.create": allow("write", "standard"), "node.restore.cancel": allow("write", "standard"), "service.list": allow(), "service.show": allow(), "service.status": allow(), "service.logs": allow(), "service.stats": allow(),
        "service.ext.docker.top": allow(), "service.ext.docker.logs.export": allow(), ...Object.fromEntries(["pause", "unpause", "kill", "logs.clear", "remove", "recreate"].map((n) => ["service.ext.docker." + n, allow("write", "standard")])), "service.ext.docker.purge": admin ? allow("write", "critical") : deny("no-rule", "write"),
        ...Object.fromEntries(["pods", "related", "hpa", "history"].map((n) => ["service.ext.kube." + n, allow()])), "service.ext.kube.scale": allow("write", "standard"), "service.ext.kube.rollout.undo": admin ? allow("write", "critical") : deny("no-rule", "write"),
        "service.ext.docker.network.connect": allow("write", "standard"), "service.ext.docker.network.disconnect": allow("write", "standard"), "service.ext.docker.compose.show": allow(), "service.ext.docker.compose.files": allow(), "service.ext.docker.compose.rebuild": allow("write", "standard"),
        "service.ext.docker.backup.list": allow(), "service.ext.docker.image.check": allow(), "service.template.list": allow(), "service.compose.history": allow(), "service.compose.show": allow(), "service.compose.import": allow("write", "standard"), "service.backup": allow("write", "standard"),
        "runtime.ext.docker.df": allow(), ...Object.fromEntries(["image.pull", "image.tag", "image.prune", "network.create", "volume.create"].map((n) => ["runtime.ext.docker." + n, allow("write", "standard")])),
        ...(admin
          ? { "service.ext.docker.exec": allow("write", "critical"), "service.compose.preview": allow(), "service.compose.set": allow("write", "critical"), "service.unit.history": allow(), "service.unit.show": allow(), "service.unit.preview": allow(), "service.unit.apply": allow("write", "critical"), "service.restore": allow("write", "critical"), "runtime.ext.docker.engine.show": allow(), "runtime.ext.docker.engine.preview": allow(), "runtime.ext.docker.engine.set": allow("write", "critical"), "runtime.ext.docker.volume.remove": allow("write", "critical"), "runtime.ext.docker.image.remove": allow("write", "critical"), "runtime.ext.docker.network.remove": allow("write", "standard"), "runtime.docker.inventory": allow() }
          : Object.fromEntries(["service.ext.docker.exec", "service.compose.set", "service.restore", "runtime.ext.docker.engine.set", "runtime.ext.docker.volume.remove", "runtime.ext.docker.network.remove", "runtime.ext.docker.image.remove"].map((op) => [op, deny("no-rule", "write")]).concat([["runtime.docker.inventory", deny("no-rule")], ["runtime.ext.docker.engine.show", deny("no-rule")], ["runtime.ext.docker.engine.preview", deny("no-rule")]]))),
        "service.start": allow("write", "standard"), "service.stop": allow("write", "standard"), "service.restart": allow("write", "standard"), "service.reload": allow("write", "standard"), "service.enable": allow("write", "standard"), "service.disable": allow("write", "standard"), "runtime.list": allow(), "gateway.status": allow(), "gateway.site.list": allow(), "cert.list": allow(), "cert.show": allow(), "cert.acme": allow("write", "standard"), "cert.delete": allow("write", "critical"),
        ...(admin
          ? {
              "identity.account.list": allow(), "identity.account.create": allow("write", "standard"), "identity.account.disable": allow("write", "critical"), "identity.account.enable": allow("write", "standard"), "identity.account.delete": allow("write", "critical"),
              "identity.group.list": allow(), "identity.group.create": allow("write", "standard"), "identity.group.delete": allow("write", "critical"), "identity.group.member.add": allow("write", "standard"), "identity.group.member.remove": allow("write", "standard"),
              "identity.account.attr.list": allow(), "identity.account.attr.set": allow("write", "standard"),
              "access.grant.list": allow(), "access.grant.create": allow("write", "standard"), "access.grant.revoke": allow("write", "critical"),
              "access.show": allow(), "access.role.show": allow(), "access.role.history": allow(),
              "access.role.rollback": allow("write", "critical"), "access.role.reset": allow("write", "critical"), "sso.oidc.client.list": allow(), "sso.oidc.client.delete": allow("write", "critical"),
              "sso.oidc.key.list": allow(), "sso.oidc.key.rotate": allow("write", "critical"), "cert.remote_cli.list": allow(), "cert.remote_cli.revoke": allow("write", "critical"),
              "cert.channel.list": allow(), "cert.channel.revoke": allow("write", "critical"), "gateway.site.set": allow("write", "standard"), "gateway.site.delete": allow("write", "critical"), "gateway.history": allow(), "gateway.show": allow(), "gateway.preview": allow(), "gateway.apply": allow("write", "critical"), "gateway.rollback": allow("write", "critical"),
              "service.candidates": allow(), "service.create": allow("write", "standard"), "service.adopt": allow("write", "critical"), "identity.session.revoke_all": allow("write", "critical"), "service.unit": allow(), "runtime.start": allow("write", "standard"),
            }
          : { "identity.account.list": deny("no-rule"), "service.candidates": deny("no-rule"), "service.create": deny("no-rule", "write"), "service.adopt": deny("no-rule", "write"), "identity.session.revoke_all": deny("no-rule", "write"), "service.unit": deny("no-rule"), "runtime.start": deny("no-rule", "write") }), "audit.authz.list": allow(), "audit.exec.list": allow(), "audit.authz.verify": allow(), "audit.exec.verify": allow(),
        "identity.session.list": allow(), "identity.session.revoke": allow("write", "standard"),
        "notify.list": allow(), "notify.read": allow("write"), "notify.read_all": allow("write"),
        "service.discovery.items": allow(), "service.discovery.config.get": allow(), "service.discovery.config.set": allow("write", "standard"), "service.monitor.findings": allow(), "service.monitor.scan": allow("write", "standard"), "service.monitor.check": allow(), "service.monitor.observe": allow(), "service.monitor.history": allow(), "system.config.show": allow(),
        "access.template.show": allow(), "access.template.dismiss": allow("write", "standard"),
        "setting.system.set": deny("no-rule", "write"),
      },
    }),
    // 资源级裁决：admin 什么都能做；member + ops 只对 web、api 有 start/stop/restart（与角色夹具一致），其余按快照
    "access.check": (p) => {
      const snapshot = handlers["access.capabilities"]().ops;
      return {
        authz_revision: 42,
        results: p.items.map((it) => {
          const base = snapshot[it.op] ?? deny("unknown-op");
          if (admin || !it.op.startsWith("service.") || base.effect !== "write") return base;
          return ["service.start", "service.stop", "service.restart"].includes(it.op) && ["web", "api"].includes(it.resource) ? base : deny("no-rule", "write");
        }),
      };
    },
    "access.explain": (p) => ({ account: p.account || "zhu", op: p.op, resource: p.resource, decision: { allow: false, rule: "builtin/deny", reason_code: "no-rule", detail: p.op + " is denied", roles: ["role/member@3", "role/ops@2"], authz_revision: 42 }, trace: [{ key: "trace.roles", args: { roles: "role/member@3, role/ops@2" } }] }),
    "audit.authz.list": (p) => auditPage(AUDIT.authz, p),
    "audit.exec.list": (p) => auditPage(AUDIT.exec, p),
    "audit.authz.verify": () => ({ records: AUDIT.authz.length, ok: true, head: AUDIT.authz.at(-1).hash, text: wireText("result.audit.intact") }),
    "audit.exec.verify": () => ({ records: AUDIT.exec.length, ok: true, head: AUDIT.exec.at(-1).hash, text: wireText("result.audit.intact") }),
    "service.discovery.items": () => ({ ...MONITOR.items, last_scan: MONITOR.last_scan }),
    "service.discovery.config.get": () => ({ directories: discoveryDirs }),
    "service.discovery.config.set": (p) => { discoveryDirs = [...(p.directories ?? [])]; return { directories: discoveryDirs }; },
    "service.monitor.findings": (p) => ({ findings: MONITOR.findings.filter((f) => !p.open || !f.resolved_at) }),
    "service.monitor.scan": () => MONITOR.last_scan,
    "service.monitor.observe": (p) => ({ path: p.path, status: "pass", checks: [{ name: "owner", status: "pass", detail: "uid 1001" }, { name: "mode", status: "pass", detail: "0755" }] }),
    "service.monitor.history": (p) => ({ name: p.name, points: Array.from({ length: 48 }, (_, i) => ({ at: Date.now() - (47 - i) * 60_000, cpu: 8 + 6 * Math.sin(i / 5) + (i % 7), memory: 180_000_000 + 30_000_000 * Math.sin(i / 9) })) }),
    "service.monitor.check": (p) => ({ service: p.name, status: "warning", checks: [{ name: "unit", status: "pass", detail: "active (running) for 10s" }, { name: "port 3000", status: "pass", detail: "listening" }, { name: "path uploads", status: "warning", detail: "mode 0777" }] }),
    "service.list": () => ({ services: SERVICES }),
    "service.status": (p) => SERVICES.find((s) => s.name === p.name),
    "service.show": (p) => {
      const info = SERVICES.find((s) => s.name === p.name);
      return { info, spec: { name: info.name, kind: info.kind, description: { web: "公司官网与下单前端", api: "订单与客户 API", nginx: "入口反向代理（发行版 unit）", postgres: "主数据库", worker: "后台任务队列", redis: "会话与缓存", metrics: "主机指标采集", backup: "夜间备份任务", grafana: "监控看板", "uptime-kuma": "外部可用性探测（compose 项目 monitoring）", minio: "对象存储", storefront: "商城前端（Deployment）", "orders-api": "订单 API（Deployment，HPA 管副本）", ledger: "总账数据库（StatefulSet，Argo CD 管着）", "log-shipper": "节点日志采集（DaemonSet）" }[info.name] ?? "", runtime: { kind: info.runtime }, monitor: { paths: [], ports: info.ports ?? [], external_deps: [] }, desired: info.desired, depends_on: info.depends_on }, monitor: { enabled: true, paths: ["/srv/airctl/services/" + info.name], external_deps: [], collect: { enabled: true, interval_seconds: 30, metrics: ["cpu", "memory"], retention_days: 7 }, alerts: [] }, plain: true, grants: info.privileged ? ["privileged"] : [], artifact_digest: "7c41e09a5b2d8f1e3a6c9b0d2e4f7a8c1b3d5e7f9a0c2e4b6d8f0a1c3e5b7d9f", stale: info.name === "api", expected: { installed_digest: "7c41e09a5b2d8f1e3a6c9b0d2e4f7a8c1b3d5e7f9a0c2e4b6d8f0a1c3e5b7d9f", exec_start: info.native?.systemd?.exec_start ?? [], uid: 1001, gid: 1001 } };
    },
    "service.logs": (p) => {
      const total = 600 + Math.floor((Date.now() / 1000) % 100000 / 3);
      const base = 600;
      if (p.cursor) {
        const from = Number(p.cursor);
        const lines = Math.random() < 0.6 ? [{ at: Math.floor(Date.now() / 1000), text: LOG_TEXT[Math.floor(Math.random() * LOG_TEXT.length)] }] : [];
        return { lines, cursor: String(from + lines.length), cut: false };
      }
      const n = Math.min(p.tail || 500, base);
      // compose 项目的合并日志：每行带 "<容器> | " 前缀（照后端）
      const members = SERVICES.find((s) => s.name === p.name)?.native?.compose?.members;
      const prefix = (line, i) => (members ? { ...line, text: members[(i * 7) % members.length].name + " | " + line.text } : line);
      return { lines: Array.from({ length: n }, (_, i) => prefix(logLine(base - n + i), i)), cursor: String(total), cut: (p.tail || 0) > base };
    },
    "service.stats": (p) => {
      const t = Date.now() / 1000;
      const seed = p.name.length;
      if (SERVICES.find((s) => s.name === p.name)?.runtime === "kube") return { cpu_ns: -1, cpu_rate: Math.floor(((0.4 + seed * 0.05) + Math.sin(t / 6) * 0.15) * 1e9), mem_bytes: Math.floor((420 + seed * 20 + Math.sin(t / 9) * 30) * 1048576), mem_limit: 1536 * 1048576, pids: -1, io_read: -1, io_write: -1, net_rx: -1, net_tx: -1, at: Math.floor(t) };
      return { cpu_rate: -1, cpu_ns: Math.floor(t * 1e9 * (0.18 + seed * 0.01) + Math.sin(t / 7) * 4e8), mem_bytes: Math.floor((180 + seed * 12 + Math.sin(t / 11) * 18) * 1048576), mem_limit: 512 * 1048576, pids: 12 + (Math.floor(t / 5) % 4), io_read: Math.floor(t * 40000), io_write: Math.floor(t * 120000 + Math.sin(t / 3) * 80000), net_rx: -1, net_tx: -1, at: Math.floor(t) };
    },
    "service.start": (p) => ({ op_id: "op-" + p.name, text: wireText("result.service.lifecycle", { verb: "start", name: p.name, phase: "running" }) }),
    "service.stop": (p) => ({ op_id: "op-" + p.name, text: wireText("result.service.lifecycle", { verb: "stop", name: p.name, phase: "stopped" }) }),
    "service.restart": (p) => ({ op_id: "op-" + p.name, text: wireText("result.service.lifecycle", { verb: "restart", name: p.name, phase: "running" }) }),
    "service.reload": (p) => ({ op_id: "op-" + p.name, text: wireText("result.service.lifecycle", { verb: "reload", name: p.name, phase: "running" }) }),
    "service.enable": (p) => ({ op_id: "op-" + p.name, text: wireText("result.service.lifecycle", { verb: "enable", name: p.name, phase: "running" }) }),
    "service.disable": (p) => ({ op_id: "op-" + p.name, text: wireText("result.service.lifecycle", { verb: "disable", name: p.name, phase: "running" }) }),
    "service.ext.docker.top": () => ({ titles: ["PID", "USER", "%CPU", "COMMAND"], processes: [["8120", "root", "0.3", "/usr/bin/tini -- /run.sh"], ["8151", "grafana", "2.1", "grafana server --homepath=/usr/share/grafana"], ["8203", "grafana", "0.0", "/usr/share/grafana/plugins/renderer"]] }),
    "service.ext.docker.logs.export": () => ({ text: LOG_TEXT.map((t, i) => "2026-12-15T13:" + String(10 + i).padStart(2, "0") + ":00Z " + t).join("\n"), cut: false }),
    ...Object.fromEntries(["pause", "unpause", "kill", "logs.clear", "remove", "purge", "recreate"].map((n) => ["service.ext.docker." + n, (p) => ({ op_id: "op-" + n + "-" + p.name, text: wireText("result.service.ext_phase", { runtime: "docker", name: p.name, phase: n }) })])),
    "service.ext.kube.pods": (p) => ({ pods: SERVICES.find((s) => s.name === p.name).native.kube.pods }),
    "service.ext.kube.related": () => KUBE_RELATED,
    "service.ext.kube.hpa": (p) => ({ name: SERVICES.find((s) => s.name === p.name).native.kube.hpa, min: 3, max: 12, current: 5, desired: 6 }),
    "service.ext.kube.history": () => ({ revisions: KUBE_REVISIONS }),
    "service.ext.kube.scale": (p) => ({ op_id: "op-scale-" + p.name, text: wireText("result.service.ext_phase", { runtime: "kube", name: p.name, phase: "scaled" }) }),
    "service.ext.kube.rollout.undo": (p) => ({ op_id: "op-undo-" + p.name, text: wireText("result.service.ext_phase", { runtime: "kube", name: p.name, phase: "rolled-back" }) }),
    "service.create": (p) => {
      if (SERVICES.some((s) => s.name === p.name)) throw new Refusal(409, "AIR-CONFLICT", wireText("err.detail.conflict"), "r-5c07");
      if (p.runtime.systemd && p.runtime.systemd.exec.argv[0] === "") throw new Refusal(400, "AIR-INVALID", wireText("err.detail.invalid_params"), "r-5c08");
      SERVICES.push(svc(p.name, "absent", { installed: false, kind: p.kind, boot: "", ports: p.monitor.ports, note: p.description }));
      return { op_id: "op-create-" + p.name, text: wireText("result.service.created", { name: p.name, path: "/srv/airctl/services/" + p.name }) };
    },
    "service.candidates": () => ({ candidates: CANDIDATES }),
    "runtime.list": () => ({ runtimes: podman ? { ...RUNTIMES, docker: { state: "ready", version: "5.2.5", endpoint: "unix:///run/podman/podman.sock", flavor: "podman", unsupported: { "engine.show": "podman has no daemon.json: its engine is configured in containers.conf, which AirCreach does not edit", "engine.preview": "podman has no daemon.json: its engine is configured in containers.conf, which AirCreach does not edit", "engine.set": "podman has no daemon.json: its engine is configured in containers.conf, which AirCreach does not edit" } } } : RUNTIMES }),
    "runtime.ext.docker.df": () => DISK,
    "runtime.docker.inventory": () => inventory,
    // 删除照后端：引擎自带的网络拒绝（AIR-SAFETY-CHECK），还有容器在用拒绝并点名（AIR-CONFLICT）
    "runtime.ext.docker.network.remove": (p) => {
      const n = inventory.networks.find((x) => x.name === p.network);
      if (!n) throw new Refusal(404, "AIR-NOT-FOUND", wireText("err.detail.not_found"), "r-4e21");
      if (n.builtin) throw new Refusal(409, "AIR-SAFETY-CHECK", wireText("err.detail.safety_check"), "r-5af0");
      if (n.users.length) throw new Refusal(409, "AIR-CONFLICT", wireText("err.detail.conflict"), "r-91c3");
      inventory = { ...inventory, networks: inventory.networks.filter((x) => x !== n) };
      return { op_id: "op-rt-network.remove", text: wireText("result.runtime.ext_applied", { runtime: "docker", name: n.name }) };
    },
    "runtime.ext.docker.volume.remove": (p) => {
      const v = inventory.volumes.find((x) => x.name === p.volume);
      if (!v) throw new Refusal(404, "AIR-NOT-FOUND", wireText("err.detail.not_found"), "r-4e22");
      if (v.users.length) throw new Refusal(409, "AIR-CONFLICT", wireText("err.detail.conflict"), "r-91c4");
      inventory = { ...inventory, volumes: inventory.volumes.filter((x) => x !== v) };
      return { op_id: "op-rt-volume.remove", text: wireText("result.runtime.ext_applied", { runtime: "docker", name: v.name }) };
    },
    "runtime.ext.docker.engine.show": () => ({ path: "/etc/docker/daemon.json", exists: true, config: { log_driver: "json-file", log_max_size: "10m", log_max_file: 3, registry_mirrors: ["https://mirror.example.com"] }, other: ["data-root", "insecure-registries"] }),
    "runtime.ext.docker.engine.preview": (p) => {
      const from = { log_driver: "json-file", log_max_size: "10m", log_max_file: "3", registry_mirrors: "https://mirror.example.com" };
      const to = Object.fromEntries(Object.entries(p).filter(([, v]) => v !== false && v !== "" && !(Array.isArray(v) && !v.length)).map(([k, v]) => [k, Array.isArray(v) ? v.join(",") : String(v)]));
      const changes = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort().filter((k) => from[k] !== to[k]).map((field) => ({ field, from: from[field] ?? "", to: to[field] ?? "" }));
      return { changes, restart: changes.length > 0, ...(changes.length ? { warning: { key: "reason.docker.engine_restart", args: { unit: "docker.service" } } } : {}) };
    },
    ...Object.fromEntries(["engine.set", "image.pull", "image.tag", "image.remove", "image.prune", "network.create", "volume.create"].map((n) => ["runtime.ext.docker." + n, () => ({ op_id: "op-rt-" + n, text: wireText("result.runtime.ext_applied", { runtime: "docker", name: n }) })])),
    "service.template.list": () => ({ templates: TEMPLATES }),
    "service.ext.docker.compose.show": () => ({ project: "shop", working_dir: COMPOSE_SHOP.working_dir, config_files: COMPOSE_SHOP.config_files, members: COMPOSE_SHOP.members.map(({ name, exit_code, ...m }) => (void exit_code, { ...m, container: name })) }),
    "service.ext.docker.compose.files": () => ({ project: "shop", working_dir: "/srv/shop", files: [{ path: "/srv/shop/compose.yaml", text: composeVersions.at(-1).text, sha256: composeVersions.at(-1).sha256 }], missing: [] }),
    "service.ext.docker.compose.rebuild": (p) => ({ op_id: "op-rebuild-" + p.name, text: wireText("result.service.ext_phase", { runtime: "docker", name: p.name, phase: "running" }) }),
    "service.compose.history": (p) => {
      const sorted = [...composeVersions].sort((a, b) => b.revision - a.revision);
      const filtered = p?.before_revision !== undefined ? sorted.filter((v) => v.revision < p.before_revision) : sorted;
      const limit = p?.limit || 20;
      const page = filtered.slice(0, limit).map(({ text, ...v }) => (void text, v));
      return { domain: "compose", target: p?.name ?? "shop", versions: page, total: sorted.length, has_more: filtered.length > limit, ...(filtered.length > limit ? { next_before: page.at(-1)?.revision } : {}) };
    },
    "service.compose.show": (p) => {
      const sorted = [...composeVersions].sort((a, b) => b.revision - a.revision);
      return p?.revision !== undefined ? sorted.find((v) => v.revision === p.revision) : sorted[0];
    },
    "service.compose.preview": (p) => {
      const latest = composeVersions.at(-1);
      return buildFixtureDiffPlan(
        "compose",
        p.name,
        p.path,
        latest?.revision ?? 0,
        latest?.sha256 ?? "",
        latest?.text ?? "",
        p.text,
        { risk_level: "medium", redacted_lines: 2 },
      );
    },
    "service.compose.import": () => ({ recorded: [], unchanged: ["/srv/shop/compose.yaml"], missing: [] }),
    "service.compose.set": (p) => {
      if (composeRace && !raced) {
        raced = true;
        composeVersions = [...composeVersions, composeVersion(composeVersions.length + 1, composeVersions.at(-1).text.replace("CONCURRENCY: \"8\"", "CONCURRENCY: \"12\""), "set", "li", "并发调到 12", 60)];
      }
      const latest = composeVersions.at(-1).revision;
      if (p.expect_revision !== latest) throw new Refusal(409, "AIR-CONFLICT", wireText("err.detail.conflict"), "r-c0f1");
      composeVersions = [...composeVersions, composeVersion(latest + 1, p.text, "set", "zhu", p.note ?? "", 0)];
      return { op_id: "op-compose-set", text: wireText("result.service.compose_written", { path: p.path, name: p.name }) };
    },
    "service.ext.docker.backup.list": () => ({ archives: backups }),
    "service.backup": (p) => {
      const archive = p.name + "-20261215-224500.tar.gz";
      backups = [{ archive, size: 48_400_000, created_at: Math.floor(Date.now() / 1000), container: p.name, image: "louislam/uptime-kuma:1.23.15", mounts: p.mounts ?? ["/app/data"] }, ...backups];
      return { op_id: "op-backup", text: wireText("result.service.archive", { path: "/aircreach/.airctl/backups/services/" + p.name + "/" + archive }), detail: { path: "/aircreach/.airctl/backups/services/" + p.name + "/" + archive, archive } };
    },
    "service.restore": (p) => ({ op_id: "op-restore", text: wireText("result.service.restored", { archive: p.archive, name: p.name }) }),
    "service.ext.docker.image.check": (p) => {
      const image = SERVICES.find((s) => s.name === p.name)?.native?.docker?.image ?? "";
      const local = "sha256:" + FP("local" + image);
      return { image, local: [image.split(":")[0] + "@" + local], remote: imageUpdate ? "sha256:" + FP("remote" + image) : local, update: imageUpdate };
    },
    ...Object.fromEntries(["network.connect", "network.disconnect"].map((n) => ["service.ext.docker." + n, (p) => ({ op_id: "op-" + n, text: wireText("result.service.ext_phase", { runtime: "docker", name: p.name, phase: n }) })])),
    "runtime.start": (p) => ({ op_id: "op-rt", text: wireText("result.runtime.started", { runtime: p.runtime }) }),
    "service.adopt": (p) => {
      const preview = "3b9f0c7e1a2d4f6b8c0e2a4d6f8b0c2e4a6d8f0b2c4e6a8d0f2b4c6e8a0d2f4b";
      if (p.source === "workload") {
        const c = CANDIDATES.find((x) => x.source === "workload" && x.ref.kube.name === p.ref.kube.name);
        const w = c.ref.kube;
        if (c.observed) throw new Refusal(422, "AIR-SAFETY-CHECK", wireText("err.detail.safety_check"), "r-8a41");
        const label = w.namespace + "/" + w.kind + "/" + w.name;
        return { ...(p.dry_run ? {} : { op_id: "op-adopt" }), text: p.dry_run ? wireText("result.adopt.preview", { what: "workload " + label, name: p.name }) : wireText("result.adopt.workload", { label, name: p.name, phase: "running" }), preview, spec: { name: p.name, kind: p.kind, description: "", runtime: { kind: "kube", kube: w }, monitor: { paths: [], ports: [], external_deps: [] }, desired: { state: "running", policy: "observe" }, depends_on: [] }, steps: ["service.register"] };
      }
      if (p.source === "container") {
        const c = CANDIDATES.find((x) => x.ref.docker?.name === p.ref.docker.name);
        const phase = c.summary.args?.state === "running" ? "running" : "stopped";
        const id = c.ref.docker.id + "f".repeat(52);
        return { ...(p.dry_run ? {} : { op_id: "op-adopt" }), text: p.dry_run ? wireText("result.adopt.preview", { what: "container " + p.ref.docker.name, name: p.name }) : wireText("result.adopt.container", { object: p.ref.docker.name, name: p.name, phase }), preview, spec: { name: p.name, kind: p.kind, description: "", runtime: { kind: "docker", docker: { container: p.ref.docker.name, id, restart: "unless-stopped" } }, monitor: { paths: [], ports: [], external_deps: [] }, desired: { state: phase, policy: "observe" }, depends_on: [] }, steps: ["service.register"] };
      }
      if (p.source === "process") {
        const c = CANDIDATES.find((x) => x.process?.process.pid === p.process.pid);
        const pr = c.process;
        const env = Object.fromEntries((p.env ?? []).map((k) => [k, "<redacted>"]));
        const spec = { name: p.name, kind: p.kind, description: "", runtime: { kind: "systemd", systemd: { run: { user: pr.user, group: pr.group }, exec: { argv: [pr.exe, ...pr.argv.slice(1)], working_dir: pr.cwd.replace(/^.*\/services\/[^/]+\/[^/]+\/?/, ""), env, env_paths: {} }, unit: { name: "airctl-" + p.name + ".service" } } }, monitor: { paths: [], ports: pr.ports, external_deps: [] }, desired: { state: "running", enabled: true, policy: "auto" }, depends_on: [] };
        const unit = "airctl-" + p.name + ".service";
        const notes = [wireText("result.adopt.note.downtime", { pid: String(pr.process.pid), descendants: String(pr.tree.length), unit }), wireText("result.adopt.note.output", { file: pr.stdout, unit }), wireText("result.adopt.note.rollback")];
        return { ...(p.dry_run ? {} : { op_id: "op-adopt" }), text: p.dry_run ? wireText("result.adopt.preview", { what: "process " + pr.process.pid, name: p.name }) : wireText("result.adopt.process", { pid: String(pr.process.pid), name: p.name, unit }), preview, spec, process: pr, notes, steps: ["service.register", "unit.dropin.apply", "service.enable", "process.stop", "service.start"] };
      }
      return { ...(p.dry_run ? {} : { op_id: "op-adopt" }), text: p.dry_run ? wireText("result.adopt.preview", { what: "unit " + p.ref.systemd.unit, name: p.name }) : wireText("result.adopt.unit", { unit: p.ref.systemd.unit, name: p.name }), preview, spec: { name: p.name, kind: p.kind, description: "监控看板", runtime: { kind: "systemd", systemd: { unit: { name: p.ref.systemd.unit } } }, monitor: { paths: [], ports: [3001], external_deps: [] }, desired: { state: "running", enabled: true, policy: "observe" }, depends_on: [] }, steps: ["service.register"] };
    },
    "service.unit": (p) => ({ unit: SERVICES.find((s) => s.name === p.name).ref.systemd.unit, text: "# 由 AirCreach 生成，请勿手改\n[Service]\nUser=" + p.name + "\nGroup=" + p.name + "\nNoNewPrivileges=yes\nProtectSystem=strict\nProtectHome=yes\nPrivateTmp=yes\nReadWritePaths=/srv/" + p.name + "/data\nRestart=on-failure\nRestartSec=5\n\n[Unit]\nStartLimitIntervalSec=60\nStartLimitBurst=3" }),
    "service.unit.history": (p) => {
      const sorted = [...unitVersions].sort((a, b) => b.revision - a.revision);
      const filtered = p?.before_revision !== undefined ? sorted.filter((v) => v.revision < p.before_revision) : sorted;
      const limit = p?.limit || 20;
      const page = filtered.slice(0, limit).map(({ text, ...v }) => (void text, v));
      return { domain: "systemd_unit", target: p.name, versions: page, total: sorted.length, has_more: filtered.length > limit, ...(filtered.length > limit ? { next_before: page.at(-1)?.revision } : {}) };
    },
    "service.unit.show": (p) => {
      const sorted = [...unitVersions].sort((a, b) => b.revision - a.revision);
      return p?.revision !== undefined ? sorted.find((v) => v.revision === p.revision) : sorted[0];
    },
    "service.unit.preview": (p) => {
      const latest = unitVersions.at(-1);
      const targetText = p?.rollback_revision !== undefined
        ? (unitVersions.find((v) => v.revision === p.rollback_revision)?.text ?? latest.text)
        : latest.text + "MemoryMax=512M\nCPUQuota=150%\n";
      return buildFixtureDiffPlan(
        "systemd_unit",
        p.name,
        latest.path,
        latest.revision,
        latest.sha256,
        latest.text,
        targetText,
        { risk_level: "medium" },
      );
    },
    "service.unit.apply": (p) => {
      const latest = unitVersions.at(-1);
      if (p.expect_revision !== latest.revision) throw new Refusal(409, "AIR-CONFLICT", wireText("err.detail.conflict"), "r-u0f1");
      const nextText = latest.text + "MemoryMax=512M\nCPUQuota=150%\n";
      unitVersions = [...unitVersions, { ...latest, revision: latest.revision + 1, sha256: FP("unit-v" + (latest.revision + 1)), size: Buffer.byteLength(nextText, "utf8"), source: "apply", author: "zhu", note: p.note ?? "", created_at: Math.floor(Date.now() / 1000), text: nextText }];
      return { op_id: "op-unit-apply", text: wireText("result.service.unit_applied", { name: p.name }) };
    },
    "system.health": () => ({ operations: 1284, failed: 3, unfinished: 0, audit_records: 1284, audit_chain: "ok" }),
    "system.config.show": () => ({
      agent: { root: "/srv/airctl", socket: "/run/airctl/api.sock", unit_dir: "/etc/systemd/system", control_unit: "airctl-ctl.service", control_user: "airctl-ctl" },
      control: { configured: true, session_ttl_seconds: 43200, read_only: false, channel_mode: "unix", channel_listen: "/run/airctl/api.sock", oidc_issuer: "https://ctl.aircreach.dev", remote_cli_listen: "127.0.0.1:7443", remote_cli_session_ttl_seconds: 3600 },
      channels: [{ channel: "ctl", current: 3 }],
    }),
    "identity.account.list": () => IDENTITY.accounts,
    // 当前调用者身份（WhoamiResult）；遥测流与事件流断开时用它探测会话是否仍有效
    "identity.whoami": () => ({ uid: 1000, account: "zhu", roles: admin ? ["admin"] : ["member", "ops"], host: "zhu", unread: unreadIds.size, via: "web" }),
    "identity.session.list": (p) => ({ sessions: SESSIONS.filter((s) => s.account === (p.account || "zhu")).sort((a, b) => b.created_at - a.created_at) }),
    "identity.session.revoke_all": (p) => {
      SESSIONS.splice(0, SESSIONS.length, ...SESSIONS.filter((s) => s.account !== p.account));
      return {};
    },
    "identity.session.revoke": (p) => {
      SESSIONS.splice(0, SESSIONS.length, ...SESSIONS.filter((s) => s.id !== p.id));
      return {};
    },
    "access.show": () => ({ roles: IDENTITY.roles }),
    "access.role.show": (p) => {
      const role = IDENTITY.roles.find((r) => r.name === p.name);
      return { role, current: (IDENTITY.versions[p.name] || []).find((v) => v.version === role.version) || null };
    },
    "access.role.history": (p) => ({ versions: IDENTITY.versions[p.name] || [] }),
    "sso.oidc.client.list": () => IDENTITY.clients,
    "sso.oidc.key.list": () => IDENTITY.keys,
    "cert.remote_cli.list": () => ({ certs: IDENTITY.remote }),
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
    "gateway.site.set": (p) => (gatewaySites.splice(0, gatewaySites.length, p.site, ...gatewaySites.filter((s) => s.name !== p.site.name)), { op_id: "op-1", text: wireText("result.gateway.site_stored", { name: p.site.name }) }),
    "gateway.site.delete": (p) => (gatewaySites.splice(0, gatewaySites.length, ...gatewaySites.filter((s) => s.name !== p.name)), { op_id: "op-2", text: wireText("result.gateway.site_deleted", { name: p.name }) }),
    "gateway.history": (p) => {
      const sorted = [...gatewayVersions].sort((a, b) => b.revision - a.revision);
      const filtered = p?.before_revision !== undefined ? sorted.filter((v) => v.revision < p.before_revision) : sorted;
      const limit = p?.limit || 20;
      const page = filtered.slice(0, limit).map(({ text, ...v }) => (void text, v));
      return { domain: "gateway", target: "gateway", versions: page, total: sorted.length, has_more: filtered.length > limit, ...(filtered.length > limit ? { next_before: page.at(-1)?.revision } : {}) };
    },
    "gateway.show": (p) => {
      const sorted = [...gatewayVersions].sort((a, b) => b.revision - a.revision);
      return p?.revision !== undefined ? sorted.find((v) => v.revision === p.revision) : sorted[0];
    },
    "gateway.preview": (p) => {
      const latest = gatewayVersions.at(-1);
      if (p?.rollback_revision !== undefined) {
        const target = gatewayVersions.find((v) => v.revision === p.rollback_revision) ?? gatewayVersions[0];
        return buildFixtureDiffPlan(
          "gateway",
          "gateway",
          undefined,
          latest.revision,
          latest.sha256,
          latest.text,
          target.text,
          {
            risk_level: "high",
            redacted_lines: 1,
            issues: [{ severity: "warning", code: "SITE_REMOVED", message: "回滚至 v" + target.revision + " 将移除 api.aircreach.dev 路由" }],
          },
        );
      }
      const proposed = renderGatewaySites(p?.sites ?? gatewaySites);
      return buildFixtureDiffPlan(
        "gateway",
        "gateway",
        undefined,
        latest.revision,
        latest.sha256,
        latest.text,
        proposed,
        {
          risk_level: "high",
          redacted_lines: 1,
          issues: [{ severity: "warning", code: "ACME_PENDING", message: "shop.aircreach.dev 尚未绑定证书，将仅响应 80 端口 ACME 验证" }],
        },
      );
    },
    "gateway.apply": (p) => {
      const latest = gatewayVersions.at(-1);
      if (p?.expect_revision !== undefined && p.expect_revision !== latest.revision) {
        throw new Refusal(409, "AIR-CONFLICT", wireText("err.detail.conflict"), "r-g0f1");
      }
      const nextText = renderGatewaySites(gatewaySites);
      gatewayVersions = [...gatewayVersions, { domain: "gateway", target: "gateway", revision: latest.revision + 1, sha256: FP("gw-v" + (latest.revision + 1)), size: Buffer.byteLength(nextText, "utf8"), source: "apply", author: "zhu", note: p?.note ?? "", created_at: Math.floor(Date.now() / 1000), text: nextText }];
      return { op_id: "op-3", text: wireText("result.gateway.applied", { n: String(gatewaySites.length) }) };
    },
    "gateway.rollback": (p) => {
      const latest = gatewayVersions.at(-1);
      if (p.expect_revision !== latest.revision) {
        throw new Refusal(409, "AIR-CONFLICT", wireText("err.detail.conflict"), "r-g0f2");
      }
      const target = gatewayVersions.find((v) => v.revision === p.target_revision) ?? gatewayVersions[0];
      gatewayVersions = [...gatewayVersions, { domain: "gateway", target: "gateway", revision: latest.revision + 1, sha256: target.sha256, size: target.size, source: "rollback", author: "zhu", note: p.note ?? "", created_at: Math.floor(Date.now() / 1000), text: target.text }];
      return { op_id: "op-4", text: wireText("result.gateway.applied", { n: String(gatewaySites.length) }) };
    },
    "cert.channel.list": () => ({ certs: channelCerts }),
    "cert.channel.revoke": (p) => {
      const now = Math.floor(Date.now() / 1000);
      const cur = channelCerts.find((c) => c.serial === p.serial);
      const revoked = { ...cur, revoked_at: now };
      const next = { ...cur, generation: cur.generation + 1, serial: "c0" + cur.serial.slice(2), fingerprint: FP("next" + cur.serial), not_after: now + 90 * 86400 };
      channelCerts = [...channelCerts.map((c) => (c.serial === p.serial ? revoked : c)), next];
      return { op_id: "op-9", revoked, current: next };
    },
    "node.hub.status": () => ({ mode: "on", node_id: "hub-1", hub_endpoint: "192.168.1.10:7443", heartbeat_sec: 30, offline_sec: 90, ca_fingerprint: CONTRACT_FINGERPRINT }),
    "node.hub.enable": (p) => ({ mode: "on", node_id: "hub-1", hub_endpoint: p.listen || ":7443", heartbeat_sec: p.heartbeat_sec || 30, offline_sec: p.offline_sec || 90, ca_fingerprint: CONTRACT_FINGERPRINT }),
    "node.hub.disable": () => ({ mode: "off", node_id: "", hub_endpoint: "", heartbeat_sec: 30, offline_sec: 90, ca_fingerprint: "" }),
    "node.list": () => ({ nodes: NODE_FIXTURE_NODES() }),
    "node.telemetry.latest": () => ["hub-1", "n-edge-a", "n-edge-b"].map((id) => { const s = makeNodeTelemetrySeries(id); return s[s.length - 1]; }),
    "node.telemetry.series": (p) => makeNodeTelemetrySeries(p.node_id || "hub-1", p.since || 0),
    "node.show": (p) => ({ node: NODE_FIXTURE_NODES().find((n) => n.id === p.id) || NODE_FIXTURE_NODES()[0], inventory_json: p.id === "n-join" ? "" : JSON.stringify({ services: [{ name: "web", kind: "server", runtime: "docker", origin: "managed", installed: true, phase: "running", ports: [8080, 8443] }, { name: "api", kind: "server", runtime: "docker", origin: "adopted", installed: true, phase: "stopped", ports: [9000] }, { name: "worker", kind: "server", runtime: "systemd", origin: "managed", installed: true, phase: "running" }, { name: "cron-report", kind: "oneshot", runtime: "systemd", origin: "registered", installed: false }] }) }),
    "node.rename": () => ({}),
    "node.labels.set": () => ({}),
    "node.leave": () => ({}),
    "node.revoke": () => ({}),
    "node.enroll": (p) => ({ node_id: "n-new", hub_endpoint: p.hub_endpoint, heartbeat_sec: 30, offline_sec: 90 }),
    "node.token.list": () => ({ tokens: NODE_FIXTURE_TOKENS() }),
    "node.token.create": (p) => ({ id: "tok-new", token: "JOIN-SECRET-ONCE-EXAMPLE", kind: p.kind || "once", label: p.label || "", expires_at: Math.floor(Date.now() / 1000) + (p.expires_in || 3600), uses_left: p.kind === "reusable" ? (p.uses || 10) : 1 }),
    "node.token.revoke": () => ({}),
    "node.desired.get": (p) => ({ present: p.node_id === "n-edge-a", envelope: p.node_id === "n-edge-a" ? { node_id: p.node_id, generation: 4, issued_at: Math.floor(Date.now() / 1000) - 120, expires_at: Math.floor(Date.now() / 1000) + 600, intents_json: JSON.stringify([{ intent: "service.stop", target: "web" }]), signature: "sig" } : { node_id: "", generation: 0, issued_at: 0, expires_at: 0, intents_json: "", signature: "" } }),
    "node.desired.submit": (p) => ({ envelope: { node_id: p.node_id, generation: 5, issued_at: Math.floor(Date.now() / 1000), expires_at: Math.floor(Date.now() / 1000) + (p.ttl_sec || 300), intents_json: p.intents_json, signature: "sig" } }),
    "node.sync.list": () => ({ jobs: NODE_FIXTURE_SYNCS() }),
    "node.sync.show": (p) => NODE_FIXTURE_SYNCS().find((j) => j.id === p.id) || NODE_FIXTURE_SYNCS()[0],
    "node.sync.create": () => ({ job: NODE_FIXTURE_SYNCS()[0] }),
    "node.sync.cancel": () => ({}),
    "node.restore.list": () => ({ jobs: NODE_FIXTURE_RESTORES() }),
    "node.restore.show": (p) => NODE_FIXTURE_RESTORES().find((j) => j.id === p.id) || NODE_FIXTURE_RESTORES()[0],
    "node.restore.create": () => ({ job: NODE_FIXTURE_RESTORES()[0] }),
    "node.restore.cancel": () => ({}),
    "cert.list": () => ({ certs: CERTS.map((c) => ({ ...c, chain: undefined })) }),
    "cert.show": (p) => CERTS.find((c) => c.name === p.name),
    "access.template.show": () => ({ digest: "8c21de9f0a6b13ce77aa", version: 4, current_version: 4, added: ["service.logs"], dropped: ["service.restart"], state: "pending" }),
    "setting.catalog": (p) => (p.digest === CATALOG.digest ? { digest: CATALOG.digest, unchanged: true } : CATALOG),
    "setting.show": () => ({ account: "zhu", catalog_digest: CATALOG.digest, revision, values, locks: {}, effective: values, system_effective: {} }),
    // 管理员读取全部 system 作用域设置项（SystemSettingValue：key / current / default）
    "setting.system.show": () => ({ items: CATALOG.items.filter((it) => it.scope === "system").map((it) => ({ key: it.key, current: it.default, default: it.default })) }),
    "setting.set": (p) => {
      values[p.key] = p.value;
      revision++;
      return { revision };
    },
    "notify.count": () => ({ total: notes.length, unread: unreadIds.size }),
    "notify.list": () => {
      const now = Math.floor(Date.now() / 1000);
      return { notifications: notes.map((n, i) => ({ ...n, last_at: now - NOTIFY_AGE_SEC[i], read: !unreadIds.has(n.id) })) };
    },
    "notify.read": (p) => ((unreadIds = new Set([...unreadIds].filter((id) => !p.ids.includes(id)))), { changed: 1 }),
    "notify.read_all": () => ((unreadIds = new Set()), { changed: 1 }),
  };
  return async (route) => {
    const req = route.request();
    const op = new URL(req.url()).pathname.split("/").pop();
    const params = JSON.parse(req.postData() || "{}");
    const h = handlers[op];
    if (!h) return route.fulfill({ status: 403, contentType: "application/json", body: JSON.stringify({ error: { code: "AIR-DENIED", text: wireText("err.detail.unknown_op", { op }), request_id: "" } }) });
    try {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ result: h(params), authz_revision: 42 }) });
    } catch (e) {
      if (!(e instanceof Refusal)) throw e;
      return route.fulfill({ status: e.status, contentType: "application/json", body: JSON.stringify({ error: { code: e.code, text: e.text, request_id: e.requestId } }) });
    }
  };
}
