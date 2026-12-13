/** 只在开发模式出现的文案（设计样张）；生产构建里由 locale.ts 的 import.meta.env.DEV 分支摇掉。 */
export const devZhCN = {
  "nav.group.develop": "开发",
  "module.showcase": "设计样张",
  "module.showcase.desc": "设计 token 与基础组件的自查页面。",
} as const;

export const devEn: Record<keyof typeof devZhCN, string> = {
  "nav.group.develop": "Develop",
  "module.showcase": "Design showcase",
  "module.showcase.desc": "Self-check page for design tokens and base components.",
};
