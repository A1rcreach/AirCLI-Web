import { clsx } from "clsx";
import { BrandMark } from "./BrandMark";
import { BrandWordmark } from "./BrandWordmark";

export interface BrandLockupProps {
  /** 星芒 A 徽标边长（像素） */
  markSize: number;
  /** 字标高度（像素） */
  wordmarkSize: number;
  /** 隐藏字标（如侧栏收起态），只留徽标 */
  wordmarkHidden?: boolean;
  /** 字标附加类（响应式显隐、墨色） */
  wordmarkClassName?: string;
  /** 给读屏的品牌名；外层已有可访问名称（如链接 aria-label）时不传，避免重复朗读 */
  label?: string;
  className?: string;
}

/**
 * AirCreach 品牌锁定组合（BrandLockup）：全站「徽标 + 字标」排布的单一真相源。
 * 只组合 BrandMark 与 BrandWordmark，不自带任何图形路径；
 * 日后优化品牌图标、字标或动效，只需改对应品牌原语，所有锁定组合自动同步。
 */
export function BrandLockup({ markSize, wordmarkSize, wordmarkHidden = false, wordmarkClassName, label, className }: BrandLockupProps) {
  return (
    <span
      data-brand-lockup="horizontal"
      className={clsx("inline-flex shrink-0 items-center gap-2.5", className)}
    >
      <BrandMark size={markSize} />
      {wordmarkHidden ? null : <BrandWordmark size={wordmarkSize} label={label} className={wordmarkClassName} />}
    </span>
  );
}
