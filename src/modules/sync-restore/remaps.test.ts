import { describe, expect, it } from "vitest";
import { draftsToRemaps, emptyRemap, validateRemaps } from "./remaps";

describe("remaps", () => {
  it("要求至少一组且含 user/group", () => {
    expect(validateRemaps([])[0]?.message).toMatch(/at least one/);
    const onlyUser = validateRemaps([{ ...emptyRemap(), run_as_user: "app" }]);
    expect(onlyUser.some((x) => x.message.includes("run_as_group"))).toBe(true);
  });

  it("path 与 port 须成对", () => {
    const base = { ...emptyRemap(), run_as_user: "app", run_as_group: "app" };
    expect(validateRemaps([{ ...base, path_from: "/a" }]).some((x) => x.message.includes("path_to"))).toBe(true);
    expect(validateRemaps([{ ...base, path_to: "/b" }]).some((x) => x.message.includes("path_from"))).toBe(true);
    expect(validateRemaps([{ ...base, port_from: "80" }]).some((x) => x.message.includes("port_to"))).toBe(true);
    expect(validateRemaps([{ ...base, port_to: "8080" }]).some((x) => x.message.includes("port_from"))).toBe(true);
  });

  it("合法多组通过；user/group 可跨组满足", () => {
    const issues = validateRemaps([
      { ...emptyRemap(), run_as_user: "app", path_from: "/a", path_to: "/b" },
      { ...emptyRemap(), run_as_group: "app", port_from: "80", port_to: "8080" },
    ]);
    expect(issues).toEqual([]);
    expect(draftsToRemaps([{ ...emptyRemap(), run_as_user: "u", run_as_group: "g", port_from: "1", port_to: "2" }])).toEqual([
      { run_as_user: "u", run_as_group: "g", path_from: "", path_to: "", port_from: 1, port_to: 2 },
    ]);
  });
});
