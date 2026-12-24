import { describe, expect, it } from "vitest";
import {
  REGION_CODES,
  hasRegionFlag,
  resolveCapabilities,
  resolveHostMeta,
  resolveOsMeta,
  resolveRegionMeta,
} from "./host-meta";

describe("host-meta: REGION_CODES & hasRegionFlag", () => {
  it("以 REGION_CATALOG 为唯一真相源导出唯一有序 2 位 ISO 地区码", () => {
    expect(REGION_CODES.length).toBeGreaterThanOrEqual(15);
    expect(new Set(REGION_CODES).size).toBe(REGION_CODES.length);
    for (const code of REGION_CODES) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(hasRegionFlag(code)).toBe(true);
      expect(hasRegionFlag(code.toLowerCase())).toBe(true);
    }
    expect(hasRegionFlag("")).toBe(false);
    expect(hasRegionFlag("JPN")).toBe(false);
    expect(hasRegionFlag("XX")).toBe(false);
  });
});

describe("host-meta: resolveRegionMeta", () => {
  it("支持常见地区别名与主机名关键词自动推导", () => {
    expect(resolveRegionMeta({ name: "Aircreach-Tokyo-Server" })).toMatchObject({
      key: "jp-tokyo",
      code: "JP",
      nameZh: "东京",
      nameEn: "Tokyo",
      continent: "as",
    });
    expect(resolveRegionMeta({ name: "Aircreach-Tokyo-Server" })).not.toHaveProperty("flag");
    expect(resolveRegionMeta({ region: "osaka" })).toMatchObject({ key: "jp-osaka", code: "JP", nameZh: "大阪" });
    expect(resolveRegionMeta({ region: "fukuoka" })).toMatchObject({ key: "jp-fukuoka", code: "JP", nameZh: "福冈" });
    expect(resolveRegionMeta({ name: "edge-sg-01" })).toMatchObject({ key: "sg", code: "SG", nameZh: "新加坡" });
    expect(resolveRegionMeta({ labels: { region: "hk" } })).toMatchObject({ key: "hk", code: "HK", nameZh: "香港" });
    expect(resolveRegionMeta({ labels: { region: "frankfurt" } })).toMatchObject({ key: "de-frankfurt", code: "DE", continent: "eu" });
    expect(resolveRegionMeta({ labels: { country: "uk" } })).toMatchObject({ key: "gb-london", code: "GB", continent: "eu" });
    expect(resolveRegionMeta({ region: "us-west" })).toMatchObject({ key: "us-west", code: "US", nameZh: "美西", continent: "na" });
    expect(resolveRegionMeta({ region: "ny" })).toMatchObject({ key: "us-east", code: "US", nameZh: "美东", continent: "na" });
    expect(resolveRegionMeta({ name: "kr-seoul-node" })).toMatchObject({ key: "kr-seoul", code: "KR", nameZh: "首尔" });
    expect(resolveRegionMeta({ region: "sydney" })).toMatchObject({ key: "au-sydney", code: "AU", nameZh: "悉尼", continent: "oc" });
  });

  it("严格防止短地区码在主机名中子串误匹配，未标注时优雅返回 null", () => {
    expect(resolveRegionMeta({ name: "gitlab-runner-01" })).toBeNull();
    expect(resolveRegionMeta({ name: "node-cache-prod" })).toBeNull();
    expect(resolveRegionMeta({ name: "backend-worker-02" })).toBeNull();
    expect(resolveRegionMeta({})).toBeNull();
  });

  it("显式 region 优先级高于 country 与 name", () => {
    const resolved = resolveRegionMeta({
      region: "osaka",
      country: "SG",
      name: "Aircreach-Tokyo-Server",
    });
    expect(resolved?.key).toBe("jp-osaka");
  });
});

describe("host-meta: resolveOsMeta", () => {
  it("准确识别常见发行版、版本号与架构", () => {
    expect(resolveOsMeta({ os: "Ubuntu 24.04.5 LTS", arch: "arm64" })).toEqual({
      distro: "ubuntu",
      label: "Ubuntu 24.04.5 LTS",
      version: "24.04.5 LTS",
      arch: "arm64",
    });
    expect(resolveOsMeta({ labels: { os: "Debian GNU/Linux 12" } })).toMatchObject({
      distro: "debian",
      label: "Debian 12",
    });
    expect(resolveOsMeta({ os: "Alpine Linux 3.20.3", arch: "amd64" })).toEqual({
      distro: "alpine",
      label: "Alpine 3.20.3",
      version: "3.20.3",
      arch: "amd64",
    });
    expect(resolveOsMeta({ os: "Rocky Linux 9.4", arch: "amd64" })).toEqual({
      distro: "rocky",
      label: "Rocky Linux 9.4",
      version: "9.4",
      arch: "amd64",
    });
    expect(resolveOsMeta({ os: "Arch Linux" })).toMatchObject({ distro: "arch", label: "Arch Linux" });
    expect(resolveOsMeta({ os: "macOS 15.2" })).toMatchObject({ distro: "macos" });
    // 未提供 OS 时诚实返回空标签，绝不臆造 Linux
    expect(resolveOsMeta({})).toEqual({ distro: "unknown", label: "", arch: undefined });
    expect(resolveOsMeta({ arch: "arm64" })).toEqual({ distro: "unknown", label: "", arch: "arm64" });
  });
});

describe("host-meta: resolveCapabilities & resolveHostMeta", () => {
  it("角色与服务端宿主能力观测生成微徽章，忽略未安装与标签猜测", () => {
    const caps = resolveCapabilities({
      isHub: true,
      hostCapabilities: [
        { kind: "systemd", state: "ready" },
        { kind: "docker", state: "stopped", flavor: "podman" },
        { kind: "kube", state: "not_installed" },
      ],
    });
    expect(caps.map((c) => c.kind)).toEqual(["hub", "systemd", "docker"]);
    expect(caps.find((c) => c.kind === "docker")?.label).toBe("Docker · podman");
    expect(caps.find((c) => c.kind === "docker")?.state).toBe("stopped");
    expect(caps.find((c) => c.kind === "docker")?.label).not.toContain("stopped");
  });

  it("resolveHostMeta 一次聚合地区、OS、角色与宿主能力", () => {
    const meta = resolveHostMeta({
      name: "Aircreach-Tokyo-Hub",
      labels: { os: "Ubuntu 24.04", arch: "arm64" },
      hostCapabilities: [
        { kind: "docker", state: "ready" },
        { kind: "systemd", state: "ready" },
      ],
      isHub: true,
    });
    expect(meta.role).toBe("hub");
    expect(meta.region?.key).toBe("jp-tokyo");
    expect(meta.os.distro).toBe("ubuntu");
    expect(meta.capabilities.map((c) => c.kind)).toEqual(["hub", "docker", "systemd"]);
  });

  it("不再靠 labels.docker 猜测 Docker 能力", () => {
    const caps = resolveCapabilities({
      hostCapabilities: [],
      // labels 不在输入里；即便调用方误传也不会读标签
    });
    expect(caps.map((c) => c.kind)).toEqual([]);
  });
});
