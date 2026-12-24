/**
 * 主机元数据纯函数推导原语：
 * - 零运行时外部依赖，不反向依赖 api / modules / components；
 * - 从主机名、labels、region、os、arch、role 与服务端 host_capabilities 观测结果解析地区坐标、发行版与能力徽章。
 * - 宿主能力只认服务端观测，不靠标签或字符串猜测。
 */

export type ContinentId = "na" | "sa" | "eu" | "af" | "as" | "oc";

export interface RegionMeta {
  /** 地区唯一标识（如 "jp-tokyo", "sg", "us-west"） */
  readonly key: string;
  /** ISO 3166-1 alpha-2 国家/地区码（如 "JP", "SG", "US"） */
  readonly code: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly continent: ContinentId;
  readonly lat: number;
  readonly lon: number;
}

export type OsDistro =
  | "ubuntu"
  | "debian"
  | "alpine"
  | "centos"
  | "rhel"
  | "fedora"
  | "arch"
  | "rocky"
  | "alma"
  | "opensuse"
  | "macos"
  | "windows"
  | "linux"
  | "unknown";

export interface OsMeta {
  readonly distro: OsDistro;
  readonly label: string;
  readonly version?: string;
  readonly arch?: string;
}

export type CapabilityKind =
  | "hub"
  | "edge"
  | "docker"
  | "systemd"
  | "kube"
  | "other";

export interface ObservedHostCapability {
  readonly kind: string;
  readonly state: string;
  readonly flavor?: string;
  readonly version?: string;
}

export interface CapabilityMeta {
  readonly key: string;
  readonly kind: CapabilityKind;
  readonly label: string;
  /** 观测状态：ready / stopped / unreachable；角色徽章无此字段 */
  readonly state?: string;
}

export interface HostMetaInput {
  readonly id?: string;
  readonly name?: string;
  readonly labels?: Readonly<Record<string, string>>;
  readonly region?: string;
  readonly country?: string;
  readonly os?: string;
  readonly arch?: string;
  readonly hostCapabilities?: readonly ObservedHostCapability[];
  readonly role?: string;
  readonly isHub?: boolean;
}

export interface ResolvedHostMeta {
  readonly region: RegionMeta | null;
  readonly os: OsMeta;
  readonly capabilities: readonly CapabilityMeta[];
  readonly role: "hub" | "edge" | "node";
}

interface RegionSpec {
  readonly key: string;
  readonly code: string;
  readonly nameZh: string;
  readonly nameEn: string;
  readonly continent: ContinentId;
  readonly lat: number;
  readonly lon: number;
  /** 明确关键词（可在主机名或地区字段中按词元匹配） */
  readonly aliases: readonly string[];
  /** 仅在明确 region/country 字段中匹配的短码（避免主机名误匹配，如 "la" 误命中 "gitlab"） */
  readonly strictAliases?: readonly string[];
}

const REGION_CATALOG: readonly RegionSpec[] = [
  {
    key: "jp-tokyo",
    code: "JP",
    nameZh: "东京",
    nameEn: "Tokyo",
    continent: "as",
    lat: 35.68,
    lon: 139.69,
    aliases: ["tokyo", "tyo", "nrt", "hnd", "jp-east", "ap-northeast-1", "japan", "东京", "日本"],
    strictAliases: ["jp"],
  },
  {
    key: "jp-osaka",
    code: "JP",
    nameZh: "大阪",
    nameEn: "Osaka",
    continent: "as",
    lat: 34.69,
    lon: 135.5,
    aliases: ["osaka", "kix", "osa", "jp-west", "ap-northeast-3", "大阪"],
  },
  {
    key: "jp-fukuoka",
    code: "JP",
    nameZh: "福冈",
    nameEn: "Fukuoka",
    continent: "as",
    lat: 33.59,
    lon: 130.4,
    aliases: ["fukuoka", "fuk", "福冈"],
  },
  {
    key: "sg",
    code: "SG",
    nameZh: "新加坡",
    nameEn: "Singapore",
    continent: "as",
    lat: 1.35,
    lon: 103.82,
    aliases: ["singapore", "sin", "ap-southeast-1", "新加坡"],
    strictAliases: ["sg"],
  },
  {
    key: "hk",
    code: "HK",
    nameZh: "香港",
    nameEn: "Hong Kong",
    continent: "as",
    lat: 22.32,
    lon: 114.17,
    aliases: ["hongkong", "hong-kong", "hkg", "ap-east-1", "香港"],
    strictAliases: ["hk"],
  },
  {
    key: "tw-taipei",
    code: "TW",
    nameZh: "台北",
    nameEn: "Taipei",
    continent: "as",
    lat: 25.03,
    lon: 121.56,
    aliases: ["taipei", "taiwan", "tpe", "台北", "台湾"],
    strictAliases: ["tw"],
  },
  {
    key: "kr-seoul",
    code: "KR",
    nameZh: "首尔",
    nameEn: "Seoul",
    continent: "as",
    lat: 37.57,
    lon: 126.98,
    aliases: ["seoul", "korea", "icn", "ap-northeast-2", "首尔", "韩国"],
    strictAliases: ["kr"],
  },
  {
    key: "cn-shanghai",
    code: "CN",
    nameZh: "上海",
    nameEn: "Shanghai",
    continent: "as",
    lat: 31.23,
    lon: 121.47,
    aliases: ["shanghai", "pvg", "cn-east", "china", "上海", "中国"],
    strictAliases: ["cn", "sha"],
  },
  {
    key: "cn-beijing",
    code: "CN",
    nameZh: "北京",
    nameEn: "Beijing",
    continent: "as",
    lat: 39.9,
    lon: 116.41,
    aliases: ["beijing", "pek", "cn-north", "北京"],
  },
  {
    key: "cn-shenzhen",
    code: "CN",
    nameZh: "深圳",
    nameEn: "Shenzhen",
    continent: "as",
    lat: 22.54,
    lon: 114.06,
    aliases: ["shenzhen", "szx", "guangzhou", "cn-south", "深圳", "广州"],
  },
  {
    key: "in-mumbai",
    code: "IN",
    nameZh: "孟买",
    nameEn: "Mumbai",
    continent: "as",
    lat: 19.08,
    lon: 72.88,
    aliases: ["mumbai", "bom", "ap-south-1", "india", "孟买", "印度"],
    strictAliases: ["in"],
  },
  {
    key: "ae-dubai",
    code: "AE",
    nameZh: "迪拜",
    nameEn: "Dubai",
    continent: "as",
    lat: 25.2,
    lon: 55.27,
    aliases: ["dubai", "dxb", "me-central-1", "uae", "迪拜"],
    strictAliases: ["ae"],
  },
  {
    key: "de-frankfurt",
    code: "DE",
    nameZh: "法兰克福",
    nameEn: "Frankfurt",
    continent: "eu",
    lat: 50.11,
    lon: 8.68,
    aliases: ["frankfurt", "fra", "eu-central-1", "germany", "法兰克福", "德国"],
    strictAliases: ["de"],
  },
  {
    key: "gb-london",
    code: "GB",
    nameZh: "伦敦",
    nameEn: "London",
    continent: "eu",
    lat: 51.51,
    lon: -0.13,
    aliases: ["london", "lhr", "eu-west-2", "britain", "伦敦", "英国"],
    strictAliases: ["gb", "uk"],
  },
  {
    key: "nl-amsterdam",
    code: "NL",
    nameZh: "阿姆斯特丹",
    nameEn: "Amsterdam",
    continent: "eu",
    lat: 52.37,
    lon: 4.9,
    aliases: ["amsterdam", "ams", "netherlands", "阿姆斯特丹", "荷兰"],
    strictAliases: ["nl"],
  },
  {
    key: "fr-paris",
    code: "FR",
    nameZh: "巴黎",
    nameEn: "Paris",
    continent: "eu",
    lat: 48.86,
    lon: 2.35,
    aliases: ["paris", "cdg", "eu-west-3", "france", "巴黎", "法国"],
    strictAliases: ["fr"],
  },
  {
    key: "us-west",
    code: "US",
    nameZh: "美西",
    nameEn: "US West",
    continent: "na",
    lat: 37.39,
    lon: -122.08,
    aliases: [
      "us-west",
      "us-west-1",
      "us-west-2",
      "lax",
      "los-angeles",
      "sfo",
      "sjc",
      "san-jose",
      "silicon",
      "seattle",
      "oregon",
      "pdx",
      "美西",
      "洛杉矶",
      "硅谷",
      "圣何塞",
      "西雅图",
    ],
    strictAliases: ["la", "sf", "us", "usa"],
  },
  {
    key: "us-east",
    code: "US",
    nameZh: "美东",
    nameEn: "US East",
    continent: "na",
    lat: 39.04,
    lon: -77.49,
    aliases: [
      "us-east",
      "us-east-1",
      "us-east-2",
      "nyc",
      "new-york",
      "jfk",
      "ewr",
      "iad",
      "ashburn",
      "virginia",
      "miami",
      "美东",
      "纽约",
      "弗吉尼亚",
    ],
    strictAliases: ["ny", "va"],
  },
  {
    key: "us-central",
    code: "US",
    nameZh: "美中",
    nameEn: "US Central",
    continent: "na",
    lat: 32.78,
    lon: -96.8,
    aliases: ["us-central", "dallas", "dfw", "chicago", "ord", "美中", "达拉斯", "芝加哥"],
  },
  {
    key: "ca-toronto",
    code: "CA",
    nameZh: "多伦多",
    nameEn: "Toronto",
    continent: "na",
    lat: 43.65,
    lon: -79.38,
    aliases: ["toronto", "yyz", "ca-central-1", "canada", "多伦多", "加拿大"],
    strictAliases: ["ca"],
  },
  {
    key: "au-sydney",
    code: "AU",
    nameZh: "悉尼",
    nameEn: "Sydney",
    continent: "oc",
    lat: -33.87,
    lon: 151.21,
    aliases: ["sydney", "syd", "ap-southeast-2", "australia", "悉尼", "澳大利亚"],
    strictAliases: ["au"],
  },
  {
    key: "br-saopaulo",
    code: "BR",
    nameZh: "圣保罗",
    nameEn: "São Paulo",
    continent: "sa",
    lat: -23.55,
    lon: -46.63,
    aliases: ["saopaulo", "sao-paulo", "gru", "sa-east-1", "brazil", "圣保罗", "巴西"],
    strictAliases: ["br"],
  },
  {
    key: "za-johannesburg",
    code: "ZA",
    nameZh: "约翰内斯堡",
    nameEn: "Johannesburg",
    continent: "af",
    lat: -26.2,
    lon: 28.05,
    aliases: ["johannesburg", "jnb", "af-south-1", "约翰内斯堡"],
    strictAliases: ["za"],
  },
];

/** 内置地区目录对应的全部唯一 ISO 3166-1 alpha-2 国家/地区码（单一真相源，供 SVG Sprite 生成与校验）。 */
export const REGION_CODES: readonly string[] = [
  ...new Set(REGION_CATALOG.map((spec) => spec.code)),
].sort();

const REGION_CODE_SET: ReadonlySet<string> = new Set(REGION_CODES);

/** 判断给定 2 位 ISO 地区码是否已收录于离线国旗 SVG Sprite。 */
export function hasRegionFlag(code?: string): boolean {
  if (!code) return false;
  return REGION_CODE_SET.has(code.trim().toUpperCase());
}

function specToRegion(spec: RegionSpec): RegionMeta {
  return {
    key: spec.key,
    code: spec.code,
    nameZh: spec.nameZh,
    nameEn: spec.nameEn,
    continent: spec.continent,
    lat: spec.lat,
    lon: spec.lon,
  };
}

/** 将文本按常见分隔符拆成小写词元，避免子串误匹配 */
function tokenize(raw: string): readonly string[] {
  return raw
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9\u4e00-\u9fff]+/u)
    .filter(Boolean);
}

function matchRegionString(raw: string, allowStrict: boolean): RegionMeta | null {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return null;
  const tokens = new Set(tokenize(normalized));

  // 1. 优先匹配带连字符的完整别名（如 us-west / ap-northeast-1 / hong-kong）或中文别名
  for (const spec of REGION_CATALOG) {
    for (const alias of spec.aliases) {
      if (normalized === alias) return specToRegion(spec);
      if (/[-\u4e00-\u9fff]/u.test(alias) && normalized.includes(alias)) {
        return specToRegion(spec);
      }
      if (tokens.has(alias)) return specToRegion(spec);
    }
    if (allowStrict && spec.strictAliases) {
      for (const alias of spec.strictAliases) {
        if (normalized === alias || tokens.has(alias)) {
          return specToRegion(spec);
        }
      }
    }
  }

  // 2. 允许主机名中明确独立词元形式的常见 2 字母地区码（仅限高辨识度词元如 sg/hk/jp/uk/kr/tw/au）
  if (!allowStrict) {
    const SAFE_HOST_SHORT: Readonly<Record<string, string>> = {
      jp: "jp-tokyo",
      sg: "sg",
      hk: "hk",
      tw: "tw-taipei",
      kr: "kr-seoul",
      uk: "gb-london",
      au: "au-sydney",
    };
    for (const tok of tokens) {
      const targetKey = SAFE_HOST_SHORT[tok];
      if (targetKey) {
        const found = REGION_CATALOG.find((s) => s.key === targetKey);
        if (found) return specToRegion(found);
      }
    }
  }

  return null;
}

/**
 * 从主机 labels / region / country / name 中推导地区元数据与经纬度。
 * 优先级：显式 region > labels.region / labels.city / labels.location > country / labels.country > name。
 */
export function resolveRegionMeta(input: {
  readonly region?: string;
  readonly country?: string;
  readonly name?: string;
  readonly labels?: Readonly<Record<string, string>>;
}): RegionMeta | null {
  const explicitCandidates = [
    input.region,
    input.labels?.region,
    input.labels?.city,
    input.labels?.location,
    input.labels?.dc,
    input.country,
    input.labels?.country,
  ];

  for (const candidate of explicitCandidates) {
    if (!candidate) continue;
    const hit = matchRegionString(candidate, true);
    if (hit) return hit;
  }

  if (input.name) {
    const hit = matchRegionString(input.name, false);
    if (hit) return hit;
  }

  return null;
}

const OS_PATTERNS: readonly { readonly distro: OsDistro; readonly label: string; readonly re: RegExp }[] = [
  { distro: "ubuntu", label: "Ubuntu", re: /ubuntu/i },
  { distro: "debian", label: "Debian", re: /debian/i },
  { distro: "alpine", label: "Alpine", re: /alpine/i },
  { distro: "rocky", label: "Rocky Linux", re: /rocky/i },
  { distro: "alma", label: "AlmaLinux", re: /alma/i },
  { distro: "centos", label: "CentOS", re: /centos/i },
  { distro: "rhel", label: "RHEL", re: /\b(?:rhel|red\s*hat)\b/i },
  { distro: "fedora", label: "Fedora", re: /fedora/i },
  { distro: "arch", label: "Arch Linux", re: /\barch(?:\s*linux)?\b/i },
  { distro: "opensuse", label: "openSUSE", re: /suse/i },
  { distro: "macos", label: "macOS", re: /mac\s*os|darwin|osx/i },
  { distro: "windows", label: "Windows", re: /windows|win32|win64/i },
  { distro: "linux", label: "Linux", re: /linux/i },
];

/** 解析操作系统发行版、版本号与架构 */
export function resolveOsMeta(input: {
  readonly os?: string;
  readonly arch?: string;
  readonly labels?: Readonly<Record<string, string>>;
}): OsMeta {
  const rawOs = (input.os || input.labels?.os || input.labels?.distro || "").trim();
  const rawArch = (input.arch || input.labels?.arch || input.labels?.architecture || "").trim() || undefined;

  if (!rawOs) {
    return { distro: "unknown", label: "", arch: rawArch };
  }

  const versionMatch = rawOs.match(/(\d+(?:\.\d+){0,2}(?:\s*LTS)?)/i);
  const version = versionMatch?.[1]?.trim();

  for (const item of OS_PATTERNS) {
    if (item.re.test(rawOs)) {
      return {
        distro: item.distro,
        label: version ? `${item.label} ${version}` : item.label,
        version,
        arch: rawArch,
      };
    }
  }

  return {
    distro: "linux",
    label: rawOs,
    version,
    arch: rawArch,
  };
}

const HOST_CAPABILITY_KIND: Record<string, { kind: CapabilityKind; label: string }> = {
  systemd: { kind: "systemd", label: "systemd" },
  docker: { kind: "docker", label: "Docker" },
  kube: { kind: "kube", label: "Kubernetes" },
};

function hostCapabilityLabel(kind: string, state: string, flavor?: string): string {
  const base = HOST_CAPABILITY_KIND[kind]?.label ?? kind;
  const engine = kind === "docker" && flavor && flavor !== "docker" ? `${base} · ${flavor}` : base;
  if (state === "ready" || !state) return engine;
  return `${engine} · ${state}`;
}

/** 解析角色与服务端宿主能力观测为微徽章（不猜标签、不认历史字符串列表） */
export function resolveCapabilities(input: {
  readonly hostCapabilities?: readonly ObservedHostCapability[];
  readonly role?: string;
  readonly isHub?: boolean;
}): CapabilityMeta[] {
  const seen = new Set<string>();
  const out: CapabilityMeta[] = [];

  const push = (meta: CapabilityMeta) => {
    const k = meta.key.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    out.push(meta);
  };

  if (input.isHub || input.role?.toLowerCase() === "hub") {
    push({ key: "hub", kind: "hub", label: "Hub" });
  } else if (input.role?.toLowerCase() === "edge") {
    push({ key: "edge", kind: "edge", label: "Edge" });
  }

  for (const raw of input.hostCapabilities ?? []) {
    const kind = raw.kind.trim().toLowerCase();
    if (!kind) continue;
    // 未安装的引擎不占徽章位；其它状态保留，便于看见“已装未就绪”。
    if (raw.state === "not_installed") continue;
    const mapped = HOST_CAPABILITY_KIND[kind];
    push({
      key: kind,
      kind: mapped?.kind ?? "other",
      label: hostCapabilityLabel(kind, raw.state, raw.flavor),
      state: raw.state,
    });
  }

  return out;
}

/** 一次解析主机全部视觉元数据 */
export function resolveHostMeta(input: HostMetaInput): ResolvedHostMeta {
  const roleRaw = (input.role || input.labels?.role || "").trim().toLowerCase();
  const role: "hub" | "edge" | "node" =
    input.isHub || roleRaw === "hub" ? "hub" : roleRaw === "edge" ? "edge" : "node";

  return {
    region: resolveRegionMeta(input),
    os: resolveOsMeta(input),
    capabilities: resolveCapabilities({
      hostCapabilities: input.hostCapabilities,
      role,
      isHub: role === "hub",
    }),
    role,
  };
}
