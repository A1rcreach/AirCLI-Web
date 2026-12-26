import { describe, expect, it } from "vitest";
import {
  asBrandedRoutePath,
  asHostId,
  asServiceId,
  asSessionId,
  asThemeId,
  isBrandedRoutePath,
  isHostId,
  isNonEmptyString,
  isServiceId,
  isThemeId,
  tryBrandedRoutePath,
  tryHostId,
  tryThemeId,
  type HostId,
  type ServiceId,
  type ThemeId,
  type Unbrand,
} from "./nominal";

describe("primitive/nominal Branded Nominal IDs", () => {
  it("HostId / ServiceId / SessionId 拒绝空字符串或纯空白，接受非空标识", () => {
    expect(isNonEmptyString("node-1")).toBe(true);
    expect(isNonEmptyString("   ")).toBe(false);
    expect(isNonEmptyString(42)).toBe(false);

    const h = asHostId("tokyo-01");
    const s = asServiceId("nginx");
    const sess = asSessionId("sess-abc");
    expect(h).toBe("tokyo-01");
    expect(s).toBe("nginx");
    expect(sess).toBe("sess-abc");
    expect(isHostId(h)).toBe(true);
    expect(isServiceId(s)).toBe(true);
    expect(tryHostId("  ")).toBeNull();
    expect(() => asHostId("")).toThrow(/HostId/);
    expect(() => asServiceId("   ")).toThrow(/ServiceId/);
  });

  it("ThemeId 仅接受注册主题集合", () => {
    const id = asThemeId("glass");
    expect(id).toBe("glass");
    expect(isThemeId("dark")).toBe(true);
    expect(isThemeId("neon-unknown")).toBe(false);
    expect(tryThemeId("glass")).toBe("glass");
    expect(tryThemeId("lumen")).toBeNull();
    expect(tryThemeId("invalid")).toBeNull();
  });

  it("BrandedRoutePath 仅接受以 / 开头的规范路径", () => {
    expect(asBrandedRoutePath("/hosts/local")).toBe("/hosts/local");
    expect(isBrandedRoutePath("/")).toBe(true);
    expect(isBrandedRoutePath("hosts/local")).toBe(false);
    expect(tryBrandedRoutePath("")).toBeNull();
    expect(() => asBrandedRoutePath("relative")).toThrow(/RoutePath/);
  });

  it("编译期名义类型隔离：不同领域 ID 与裸 string 不可互赋", () => {
    const acceptHost = (id: HostId): Unbrand<HostId> => id;
    const acceptService = (id: ServiceId): string => id;
    const acceptTheme = (id: ThemeId): string => id;

    const host = asHostId("local");
    const service = asServiceId("api");
    const theme = asThemeId("dark");

    expect(acceptHost(host)).toBe("local");
    expect(acceptService(service)).toBe("api");
    expect(acceptTheme(theme)).toBe("dark");

    // @ts-expect-error 裸 string 不可直接传入 HostId
    void (() => acceptHost("local"));
    // @ts-expect-error ServiceId 不可混传为 HostId
    void (() => acceptHost(service));
    // @ts-expect-error HostId 不可混传为 ServiceId
    void (() => acceptService(host));
    // @ts-expect-error 裸 ThemeName 不可未经 asThemeId 传入 ThemeId
    void (() => acceptTheme("dark"));
  });
});
