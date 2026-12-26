import { describe, expect, it } from "vitest";
import { createRouteHistoryStore } from "./history-stack";

describe("createRouteHistoryStore 站内路由栈", () => {
  it("首次进入页面时无站内上一页，回落首页", () => {
    const store = createRouteHistoryStore();
    store.sync("/hosts/tokyo-1/services", "/hosts/tokyo-1/services", 0);
    expect(store.getSnapshot()).toEqual({ canGoBack: false, previousEntry: null });
    expect(store.getBackPlan()).toBeNull();
  });

  it("PUSH 记录站内跳转并支持回填栈顶标题", () => {
    const store = createRouteHistoryStore();
    store.sync("/hosts/tokyo-1/services", "/hosts/tokyo-1/services", 0);
    store.updateTopTitle("/hosts/tokyo-1/services", "服务清单");
    store.sync("/governance/enroll", "/governance/enroll", 1);
    store.updateTopTitle("/governance/enroll", "节点接入");

    expect(store.getSnapshot()).toEqual({
      canGoBack: true,
      previousEntry: { pathname: "/hosts/tokyo-1/services", title: "服务清单" },
    });
    expect(store.getBackPlan()?.delta).toBe(-1);
  });

  it("同 pathname 仅 query 变化时替换栈顶不堆叠，且返回步长跳过中间 query 历史", () => {
    const store = createRouteHistoryStore();
    store.sync("/overview", "/overview", 0);
    store.sync("/hosts/tokyo-1/services", "/hosts/tokyo-1/services", 1);
    store.updateTopTitle("/hosts/tokyo-1/services", "服务清单");
    store.sync("/hosts/tokyo-1/services", "/hosts/tokyo-1/services?q=ng", 2);
    store.sync("/hosts/tokyo-1/services", "/hosts/tokyo-1/services?q=nginx", 3);

    expect(store.getEntries()).toHaveLength(2);
    expect(store.getEntries()[1]?.title).toBe("服务清单");
    expect(store.getEntries()[1]?.href).toBe("/hosts/tokyo-1/services?q=nginx");
    // 从 idx=3 一步跳回 idx=0，跳过 2 条 query-only 历史
    expect(store.getBackPlan()?.delta).toBe(-3);
  });

  it("POP（游标回退）精准出栈，杜绝 A↔B 返回死循环", () => {
    const store = createRouteHistoryStore();
    store.sync("/overview", "/overview", 0);
    store.sync("/hosts/a/services", "/hosts/a/services", 1);
    store.updateTopTitle("/hosts/a/services", "服务清单");
    store.sync("/governance/enroll", "/governance/enroll", 2);

    // 模拟浏览器后退回 /hosts/a/services (idx 1 < 2)
    store.sync("/hosts/a/services", "/hosts/a/services", 1);
    expect(store.getEntries().map((e) => e.pathname)).toEqual(["/overview", "/hosts/a/services"]);
    expect(store.getSnapshot().previousEntry?.pathname).toBe("/overview");

    // 再次后退回 /overview (idx 0 < 1)
    store.sync("/overview", "/overview", 0);
    expect(store.getSnapshot()).toEqual({ canGoBack: false, previousEntry: null });
  });

  it("超出容量上限（30）时自动裁剪最早条目", () => {
    const store = createRouteHistoryStore(3);
    store.sync("/p1", "/p1", 0);
    store.sync("/p2", "/p2", 1);
    store.sync("/p3", "/p3", 2);
    store.sync("/p4", "/p4", 3);
    expect(store.getEntries().map((e) => e.pathname)).toEqual(["/p2", "/p3", "/p4"]);
  });
});
