/** 只在开发模式出现的文案（设计样张）；生产构建里由 locale 加载器的 import.meta.env.DEV 分支摇掉。 */
export const devZhCN = {
  "module.showcase": "设计样张",
  "module.showcase.desc": "设计 token 与基础组件的自查页面。",
} as const;

export const devEn: Record<keyof typeof devZhCN, string> = {
  "module.showcase": "Design showcase",
  "module.showcase.desc": "Self-check page for design tokens and base components.",
};

export type DevMessageKey = keyof typeof devZhCN;
