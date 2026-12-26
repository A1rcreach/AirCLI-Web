import { describe, expect, it } from "vitest";
import { NAV_CONTRIBUTIONS, NAV_SCOPES } from "./contributions";
import { composeNavigationTree, defineNavContribution } from "./registry";
import { NAV_TREE } from "./tree";

describe("NavContribution 开放封闭导航注册表", () => {
  it("按确定性 order 聚合全部 4 个作用域与 15 份业务域贡献", () => {
    expect(NAV_TREE.map((s) => s.id)).toEqual(["global", "host", "governance", "account"]);
    expect(NAV_CONTRIBUTIONS.length).toBe(15);
    const hostScope = NAV_TREE.find((s) => s.id === "host");
    expect(hostScope?.children.map((c) => c.id)).toEqual([
      "overview",
      "services",
      "gateway",
      "runtimes",
      "accounts",
      "system",
    ]);
  });

  it("乱序注册贡献仍能输出完全一致的确定性导航树", () => {
    const reversed = composeNavigationTree([...NAV_SCOPES].reverse(), [...NAV_CONTRIBUTIONS].reverse());
    expect(reversed.map((s) => s.id)).toEqual(NAV_TREE.map((s) => s.id));
    for (let i = 0; i < NAV_TREE.length; i++) {
      expect(reversed[i]?.children.map((c) => c.id)).toEqual(NAV_TREE[i]?.children.map((c) => c.id));
    }
  });

  it("拦下重复贡献 ID、未注册作用域与重复路由路径冲突", () => {
    const c1 = defineNavContribution({
      id: "dup.id",
      scope: "global",
      order: 1,
      children: [],
    });
    expect(() => composeNavigationTree(NAV_SCOPES, [c1, c1])).toThrow(/导航贡献 ID 重复/);

    const badScope = defineNavContribution({
      id: "bad.scope",
      scope: "unknown" as "global",
      order: 1,
      children: [],
    });
    expect(() => composeNavigationTree(NAV_SCOPES, [badScope])).toThrow(/未注册的作用域/);

    const dupRoute = defineNavContribution({
      id: "dup.route",
      scope: "global",
      order: 99,
      children: [
        {
          kind: "route",
          id: "global:dup-overview",
          path: "/overview",
          matchPath: "/overview",
          moduleId: "overview",
          titleKey: "nav.global.overview",
          requires: null,
        },
      ],
    });
    expect(() => composeNavigationTree(NAV_SCOPES, [...NAV_CONTRIBUTIONS, dupRoute])).toThrow(/导航贡献冲突：路径/);
  });
});
