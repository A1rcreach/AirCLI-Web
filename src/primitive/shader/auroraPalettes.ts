/**
 * AirCreach 官方多主题 GLSL 极光调色板（归一化线性 RGB 浮点三元组）。
 * 色彩叙事（v16 极夜炭墨 × 冷暖氛围光场）：
 * - dark：近中性极夜炭墨底（#09090D），大幅压低蓝色占比，丝带与光影以 Dawn Rose 玫瑰粉、Daylight Ice 冰川青、Frost 冰霜为主光，蓝色仅作极微弱暗部骨架；
 * - light：Pearl White 珍珠白底上的 Dawn Rose、Daylight Ice 与 Morning Aurora 日光棱镜丝带；
 * - glass：清透冰川青与微暖玫瑰棱镜折射；
 * - violet / slate：同步各自主题色阶与微暖色散高光；
 * - lumen：中性光学黑曜石底上的液态铂金、光学冰青与暖香槟焦散，零紫色。
 */

import { includesLiteral } from "../includes-literal";
import { THEMES, type ThemeName } from "../theme/names";

export type AuroraThemeName = ThemeName;
export type Vec3 = readonly [number, number, number];

export interface AuroraPalette {
  readonly bg: Vec3;
  /** 极低存在感暗部骨架（dark 下仅极少量深靛青，绝不主宰画面） */
  readonly c1: Vec3;
  /** 玫瑰霞光丝带主色（Dawn Rose） */
  readonly c2: Vec3;
  /** 冰川青光刃（Daylight Ice） */
  readonly c3: Vec3;
  /** 冰霜青白高光过渡（Frost） */
  readonly c4: Vec3;
  /** 极光锐边镜面高光（Pure Pearl / Dawn） */
  readonly c5: Vec3;
  /** 晨曦玫瑰主高光（Dawn Rose #FFE4ED） */
  readonly c6: Vec3;
  /** 0 = 深空暗色叠加模式，1 = 浅色日光棱镜折射模式 */
  readonly lightMode: number;
  /** 整体丝绸光场强度系数（退居氛围层） */
  readonly intensity: number;
}

function hexToVec3(r: number, g: number, b: number): Vec3 {
  return [r / 255, g / 255, b / 255];
}

export const AURORA_PALETTES: Readonly<Record<AuroraThemeName, AuroraPalette>> = {
  dark: {
    bg: hexToVec3(9, 9, 13),         // #09090D 极夜炭墨底（近中性零蓝雾）
    c1: hexToVec3(44, 47, 58),       // 中性石墨暗部骨架（< 10% 权重，零靛青偏色）
    c2: hexToVec3(255, 196, 220),    // #FFC4DC Dawn Rose 玫瑰丝带体
    c3: hexToVec3(194, 237, 255),    // #C2EDFF Daylight Ice 冰川青主光刃
    c4: hexToVec3(159, 216, 255),    // #9FD8FF Frost 冰霜过渡
    c5: hexToVec3(252, 249, 255),    // #FCF9FF 极细镜面锋线
    c6: hexToVec3(255, 228, 237),    // #FFE4ED Dawn Rose 晨曦玫瑰高光
    lightMode: 0,
    intensity: 0.54,
  },
  light: {
    bg: hexToVec3(248, 249, 253),    // #F8F9FD Pearl White
    c1: hexToVec3(196, 192, 248),    // Morning Aurora 柔和丝带
    c2: hexToVec3(178, 214, 255),    // Prism Sky
    c3: hexToVec3(166, 230, 255),    // Daylight Ice 棱镜青刃
    c4: hexToVec3(222, 238, 255),    // Soft Frost
    c5: hexToVec3(255, 255, 255),    // Sunlit Specular
    c6: hexToVec3(255, 206, 226),    // Dawn Rose 晨曦玫瑰丝边
    lightMode: 1,
    intensity: 0.72,
  },
  glass: {
    bg: hexToVec3(236, 247, 255),    // #ECF7FF Crystal Mist
    c1: hexToVec3(164, 220, 255),    // Sky Refraction
    c2: hexToVec3(148, 236, 248),    // Cyan Prism
    c3: hexToVec3(144, 238, 228),    // Glacial Teal Blade
    c4: hexToVec3(218, 230, 255),    // Soft Frost Mist
    c5: hexToVec3(248, 253, 255),    // Pure Specular
    c6: hexToVec3(255, 208, 230),    // Subtle Dawn Rose Prism
    lightMode: 1,
    intensity: 0.70,
  },
  violet: {
    bg: hexToVec3(12, 9, 18),        // Deep Violet Charcoal
    c1: hexToVec3(98, 78, 178),      // Muted Nebula
    c2: hexToVec3(228, 170, 245),    // Soft Lavender Rose
    c3: hexToVec3(186, 228, 255),    // Ice Edge
    c4: hexToVec3(216, 180, 254),    // Lavender
    c5: hexToVec3(248, 246, 255),    // Dawn
    c6: hexToVec3(255, 186, 218),    // Dawn Rose
    lightMode: 0,
    intensity: 0.56,
  },
  slate: {
    bg: hexToVec3(11, 13, 18),       // Neutral Slate Charcoal
    c1: hexToVec3(62, 82, 118),      // Muted Slate Skeleton
    c2: hexToVec3(242, 194, 216),    // Soft Rose
    c3: hexToVec3(184, 228, 252),    // Glacial Ice
    c4: hexToVec3(203, 213, 225),    // Frost Slate
    c5: hexToVec3(241, 245, 249),    // Mist Specular
    c6: hexToVec3(250, 210, 228),    // Muted Rose Shimmer
    lightMode: 0,
    intensity: 0.50,
  },
  lumen: {
    bg: hexToVec3(8, 9, 11),          // Neutral Optical Obsidian 中性光学黑曜石底
    c1: hexToVec3(56, 64, 72),        // Liquid Platinum 液态铂金暗部骨架
    c2: hexToVec3(216, 228, 234),     // Liquid Platinum 液态铂金丝带体
    c3: hexToVec3(134, 222, 232),     // Optical Ice-Cyan 光学冰青焦散
    c4: hexToVec3(188, 234, 240),     // Prism Frost 棱镜霜白过渡
    c5: hexToVec3(250, 253, 255),     // Specular Edge 镜面锋线
    c6: hexToVec3(242, 226, 194),     // Warm Champagne 暖香槟焦散点缀
    lightMode: 0,
    intensity: 0.62,
  },
};

export function resolveAuroraTheme(raw: string | undefined | null): AuroraThemeName {
  return includesLiteral(THEMES, raw) ? raw : "dark";
}
