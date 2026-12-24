import { createStorageStore, jsonCodec, STORAGE_KEYS } from "../../primitive/storage";
import { isThemeName } from "../../theme/theme";
import type { ThemeName } from "../../theme/types";
import { OPTICAL_TOKENS, type TokenOverrides } from "./optical-tokens";

/**
 * 主题实验预览状态：只保存在当前浏览器，按主题分桶，不写服务端设置。
 * 应用方式是 <html> 行内自定义属性覆盖；还原时移除行内覆盖，回到 tokens.css 的值。
 */
const KNOWN = new Set<string>(OPTICAL_TOKENS.map((t) => t.name));

type PreviewState = Partial<Record<ThemeName, Record<string, string>>>;

function normalize(parsed: unknown): PreviewState | undefined {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return undefined;
  const out: PreviewState = {};
  for (const [theme, values] of Object.entries(parsed as Record<string, unknown>)) {
    if (!isThemeName(theme) || !values || typeof values !== "object") continue;
    const bucket: Record<string, string> = {};
    for (const [name, value] of Object.entries(values as Record<string, unknown>)) {
      if (KNOWN.has(name) && typeof value === "string") bucket[name] = value;
    }
    out[theme] = bucket;
  }
  return out;
}

const store = createStorageStore<PreviewState>({
  key: STORAGE_KEYS.themeLabPreview,
  fallback: {},
  codec: jsonCodec<PreviewState>({ validate: normalize }),
});

let appliedTheme: ThemeName | null = null;
let appliedNames = new Set<string>();

export function subscribeThemeLab(listener: () => void): () => void {
  return store.subscribe(listener);
}

export function getThemeLabState(): PreviewState {
  return store.get();
}

export function overridesFor(theme: ThemeName): TokenOverrides {
  return store.get()[theme] ?? {};
}

/** 把某主题的预览覆盖应用到根元素；切换主题时先撤掉上一主题的覆盖。 */
export function applyThemeLab(theme: ThemeName, root: HTMLElement = document.documentElement) {
  for (const name of appliedNames) root.style.removeProperty(name);
  appliedNames = new Set();
  appliedTheme = theme;
  for (const [name, value] of Object.entries(overridesFor(theme))) {
    root.style.setProperty(name, value);
    appliedNames.add(name);
  }
}

function commit(next: PreviewState) {
  store.set(next);
  if (appliedTheme) applyThemeLab(appliedTheme);
}

export function setThemeLabOverride(theme: ThemeName, name: string, value: string) {
  if (!KNOWN.has(name)) return;
  const state = store.get();
  commit({ ...state, [theme]: { ...(state[theme] ?? {}), [name]: value } });
}

export function resetThemeLab(theme: ThemeName) {
  const next: PreviewState = Object.fromEntries(Object.entries(store.get()).filter(([k]) => k !== theme));
  commit(next);
}
