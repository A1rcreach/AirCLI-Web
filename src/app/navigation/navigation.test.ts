import { describe, expect, it } from "vitest";
import { getModuleById, MODULES } from "../../modules/registry";
import { parseAppScope } from "../../navigation";
import { testCatalog } from "../../settings/testing";
import {
  collectAllRoutes,
  matchNavPath,
  NAV_TREE,
  projectAccountMenu,
  projectBreadcrumbs,
  projectGlobalNav,
  projectNavCommands,
  projectSidebarSections,
} from "./index";

const identityTranslate = (key: string) => key;
const allowAll = () => undefined;

const SAMPLE_CATALOG = testCatalog();

describe("统一声明式导航树：结构与模块一致性", () => {
  it("所有路由节点均引用已登记模块，且所有 group 节点编译期与运行期均无 path", () => {
    const routes = collectAllRoutes(NAV_TREE);
    expect(routes.length).toBeGreaterThan(20);
    for (const r of routes) {
      expect(getModuleById(r.moduleId), `route ${r.id} references unknown module ${r.moduleId}`).toBeDefined();
    }
    for (const scope of NAV_TREE) {
      for (const child of scope.children) {
        if (child.kind === "group") {
          expect("path" in child).toBe(false);
        }
      }
    }
    // 确认拆分与正名后的新模块均已登记
    for (const id of ["host-telemetry", "discovery", "service-alerts", "fleet", "sync-restore", "platform-settings"]) {
      expect(MODULES.some((m) => m.id === id)).toBe(true);
    }
  });
});

describe("统一声明式导航树：路径匹配与权限门卫收敛", () => {
  it("精确匹配单机、服务深层子页、静态视图优先于动态实体、审计 exec 权限特化", () => {
    const hostOverview = matchNavPath("/hosts/local");
    expect(hostOverview.scope).toBe("host");
    expect(hostOverview.moduleId).toBe("host-telemetry");
    expect(hostOverview.requires).toBeNull();

    const svcNew = matchNavPath("/hosts/local/services/new");
    expect(svcNew.moduleId).toBe("services");
    expect(svcNew.requires).toBe("service.list");
    expect(svcNew.chain.map((c) => c.node.kind)).toEqual(["route", "view"]);

    const userDetail = matchNavPath("/hosts/local/users/alice");
    expect(userDetail.moduleId).toBe("host-users");
    expect(userDetail.requires).toBeNull();

    const certDetail = matchNavPath("/hosts/local/certificates/edge.pem");
    expect(certDetail.moduleId).toBe("certificates");
    expect(certDetail.requires).toBe("cert.show");
    expect(certDetail.resource).toBe("edge.pem");

    const svcLogs = matchNavPath("/hosts/edge-1/services/nginx/logs");
    expect(svcLogs.moduleId).toBe("services");
    expect(svcLogs.requires).toBe("service.logs");
    expect(svcLogs.resource).toBe("nginx");
    expect(svcLogs.chain.map((c) => c.node.kind)).toEqual(["route", "entity", "view"]);

    const svcPanel = matchNavPath("/hosts/local/services/web/x/compose");
    expect(svcPanel.chain.map((c) => c.node.id)).toEqual([
      "host:services",
      "host:services:detail",
      "host:services:panel",
    ]);

    const disc = matchNavPath("/hosts/local/discovery");
    expect(disc.moduleId).toBe("discovery");
    expect(disc.requires).toBe("service.discovery.items");

    const alerts = matchNavPath("/hosts/local/alerts");
    expect(alerts.moduleId).toBe("service-alerts");
    expect(alerts.requires).toBe("service.monitor.alerts");

    const directory = matchNavPath("/governance/enroll");
    expect(directory.chain.map((c) => c.node.id)).toEqual(["gov:fleetDirectory"]);
    expect(directory.requires).toBe("node.list");

    const setup = matchNavPath("/governance/enroll/setup");
    expect(setup.moduleId).toBe("fleet");
    expect(setup.chain.map((c) => c.node.id)).toEqual(["gov:enrollSetup"]);
    expect(setup.requires).toBe("node.hub.status");

    const joinTokens = matchNavPath("/governance/enroll/tokens");
    expect(joinTokens.chain.map((c) => c.node.id)).toEqual(["gov:enrollTokens"]);
    expect(joinTokens.requires).toBe("node.token.list");

    const roles = matchNavPath("/governance/identity/roles/admin");
    expect(roles.moduleId).toBe("identity");
    expect(roles.requires).toBe("access.show");

    const execAudit = matchNavPath("/governance/audit/exec/42");
    expect(execAudit.moduleId).toBe("audit");
    expect(execAudit.requires).toBe("audit.exec.list");
  });
});

describe("统一声明式导航树：多表面投影与多层面包屑", () => {
  it("全局顶栏、治理侧栏（含 roles 与动态平台设置分类）、个人侧栏与头像菜单同源投影", () => {
    const globalItems = projectGlobalNav({ pathname: "/governance/enroll", translate: identityTranslate, navDenial: allowAll });
    expect(globalItems.map((i) => i.id)).toEqual(["global:overview", "global:dashboard", "global:governance"]);
    expect(globalItems[2]?.active).toBe(true);

    const govSections = projectSidebarSections({
      pathname: "/governance/identity/roles",
      scope: parseAppScope("/governance/identity/roles"),
      translate: identityTranslate,
      navDenial: allowAll,
      catalog: SAMPLE_CATALOG,
      locale: "zh-CN",
    });
    expect(govSections.map((s) => s.id)).toEqual(["enroll", "identity", "sso", "security", "operations", "settings"]);
    const identityGroup = govSections.find((s) => s.id === "identity");
    expect(identityGroup?.items.map((i) => i.id)).toEqual([
      "gov:identityAccounts",
      "gov:identityRoles",
      "gov:identityTokens",
      "gov:identityCredentials",
    ]);
    expect(identityGroup?.items[1]?.active).toBe(true);

    const enrollGroup = govSections.find((s) => s.id === "enroll");
    expect(enrollGroup?.title).toBe("nav.gov.group.enroll");
    expect(enrollGroup?.items.map((i) => [i.id, i.path])).toEqual([
      ["gov:fleetDirectory", "/governance/enroll"],
      ["gov:enrollSetup", "/governance/enroll/setup"],
      ["gov:enrollTokens", "/governance/enroll/tokens"],
    ]);
    const tokensSections = projectSidebarSections({
      pathname: "/governance/enroll/tokens",
      scope: parseAppScope("/governance/enroll/tokens"),
      translate: identityTranslate,
      navDenial: allowAll,
      catalog: SAMPLE_CATALOG,
      locale: "zh-CN",
    });
    expect(tokensSections.find((s) => s.id === "enroll")?.items.filter((i) => i.active).map((i) => i.id)).toEqual(["gov:enrollTokens"]);

    const settingsGroup = govSections.find((s) => s.id === "settings");
    expect(settingsGroup?.items.length).toBeGreaterThan(0);

    const accountMenu = projectAccountMenu({ translate: identityTranslate });
    expect(accountMenu.map((i) => i.to)).toEqual(["/account/settings", "/account/sessions", "/account/performance"]);

    const cmds = projectNavCommands({ activeHostId: "edge-1", translate: identityTranslate, navDenial: allowAll });
    expect(cmds.some((c) => c.path === "/governance/identity/roles")).toBe(true);
    expect(cmds.some((c) => c.path === "/hosts/$hostId/alerts")).toBe(true);
    for (const path of ["/governance/enroll/setup", "/governance/enroll/tokens"]) {
      expect(cmds.some((c) => c.path === path)).toBe(true);
    }
  });

  it("多层面包屑：服务深层子页、动态实体骨架占位、无权父级降级为不可点击文本", () => {
    // 1. 服务深层子页
    const crumbs = projectBreadcrumbs("/hosts/local/services/nginx/logs", {
      translate: identityTranslate,
      navDenial: allowAll,
    });
    expect(crumbs.map((c) => ({ label: c.label, to: c.to, current: c.current }))).toEqual([
      { label: "nav.host.servicesList", to: "/hosts/$hostId/services", current: false },
      { label: "nginx", to: "/hosts/$hostId/services/$name", current: false },
      { label: "services.tab.logs", to: undefined, current: true },
    ]);

    // 2. 实体尚未加载时的骨架占位（catalog 为 undefined 时设置分类进入 loading）
    const loadingCrumbs = projectBreadcrumbs("/governance/settings/audit", {
      translate: identityTranslate,
      navDenial: allowAll,
      catalog: undefined,
      locale: "zh-CN",
    });
    expect(loadingCrumbs[loadingCrumbs.length - 1]?.loading).toBe(true);

    // 3. 权限隐藏导致父级不可访问时，中间层级自动移除链接，防止断链/越权引导
    const restrictedCrumbs = projectBreadcrumbs("/hosts/local/services/nginx/logs", {
      translate: identityTranslate,
      navDenial: (op) => (op === "service.list" ? "无权限" : undefined),
    });
    expect(restrictedCrumbs[0]?.to).toBeUndefined();
    expect(restrictedCrumbs[1]?.to).toBe("/hosts/$hostId/services/$name");
    expect(restrictedCrumbs[2]?.current).toBe(true);

    // 4. 治理与个人态完整层级
    const govCrumbs = projectBreadcrumbs("/governance/identity/roles/admin", {
      translate: identityTranslate,
      navDenial: allowAll,
    });
    expect(govCrumbs.map((c) => c.label)).toEqual(["nav.global.governance", "nav.gov.identityRoles", "admin"]);

    const setupCrumbs = projectBreadcrumbs("/governance/enroll/setup", {
      translate: identityTranslate,
      navDenial: allowAll,
    });
    expect(setupCrumbs.map((c) => ({ label: c.label, current: c.current }))).toEqual([
      { label: "nav.global.governance", current: false },
      { label: "nav.gov.enrollSetup", current: true },
    ]);

    const accountCrumbs = projectBreadcrumbs("/account/settings/appearance", {
      translate: identityTranslate,
      navDenial: allowAll,
      catalog: SAMPLE_CATALOG,
      locale: "zh-CN",
    });
    expect(accountCrumbs.map((c) => c.label)).toEqual(["nav.account.scope", "外观"]);
  });
});
