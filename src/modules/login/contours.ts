/**
 * 等高线：围绕一个“山顶”的一组闭合曲线，间距约为 brand.md 的 28px，用几道低频正弦扰动成地形的样子。
 * 纯函数、确定性（同样的参数得到同样的路径），截图和测试都稳定。
 */
export interface ContourOptions {
  cx: number;
  cy: number;
  count: number;
  gap: number;
  /** 每圈的取样点数 */
  points?: number;
}

export function contourPaths({ cx, cy, count, gap, points = 120 }: ContourOptions): string[] {
  const out: string[] = [];
  for (let k = 0; k < count; k++) {
    const r = gap * (k + 1);
    let d = "";
    for (let i = 0; i < points; i++) {
      const a = (i / points) * Math.PI * 2;
      // 相位随圈数缓慢漂移：相邻两圈形状接近、不会相交，远处的圈又不是同心的复制
      const w = 1 + 0.055 * Math.sin(3 * a + 0.6 + k * 0.1) + 0.03 * Math.sin(5 * a - 1.1 - k * 0.07) + 0.045 * Math.sin(2 * a + 2.2 + k * 0.05);
      const x = cx + Math.cos(a) * r * w;
      const y = cy + Math.sin(a) * r * w * 0.82;
      d += (i === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
    }
    out.push(d + "Z");
  }
  return out;
}
