/**
 * AirCreach 原生 GLSL 立体丝绸极光着色器（v15 锐利折痕 + 冷暖光学对撞，零 Three.js）。
 *
 * 算法设计（告别糊雾，还原官方立体极光丝带）：
 * - 底层保留克制的 Midnight Navy 大气深空，蓝紫不再铺满整屏；
 * - 叠加 3 条解析式域翘曲丝绸光带（Analytic Silk Ribbon Caustics）：
 *   每条光带由「锋利晶亮脊线（razor）+ 陡峭焦散高光（crest）+ 单侧半透明丝绸拖尾（drape）」构成立体折痕；
 * - 棱镜色散微偏移：脊线一侧折射 Daylight Ice 冰川青冷光刃，另一侧渗入克制的 Dawn Rose 玫瑰霞光暖边，
 *   透过上层磨砂水晶玻璃呈现极富呼吸感的电影级景深与冷暖层次。
 */

export const AURORA_VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;

void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

export const AURORA_FRAGMENT_SHADER = `
precision highp float;

varying vec2 v_uv;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec3 u_bg;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;
uniform vec3 u_c4;
uniform vec3 u_c5;
uniform vec3 u_c6;
uniform float u_lightMode;
uniform float u_intensity;
uniform float u_detail;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 3; i++) {
    value += amp * noise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    amp *= 0.48;
  }
  return value;
}

// 解析式立体丝绸折痕：一边锋利高光脊线，另一边丝绸衰减拖尾
// 返回 vec3(sharpRazor, causticCrest, oneSidedDrape)
vec3 silkFold(float d, float sharpness, float tailDecay) {
  float ad = abs(d);
  float razor = exp(-ad * sharpness);
  float crest = pow(max(0.0, 1.0 - ad * (sharpness * 0.24)), 4.2);
  float drape = exp(-max(d, 0.0) * tailDecay) * smoothstep(-0.024, 0.012, d);
  return vec3(razor, crest, drape);
}

void main() {
  vec2 uv = v_uv;
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y - 0.5);

  // 慢拍电影流体时间轴
  float t = u_time * 0.095;

  // 二阶域翘曲：驱动丝绸自然扭转与细微织纹
  vec2 q = vec2(
    fbm(p * 1.25 + vec2(t * 0.65, -t * 0.35)),
    fbm(p * 1.25 + vec2(-t * 0.42, t * 0.58) + vec2(5.2, 1.3))
  );
  // Layer 2 质量细节：u_detail < 0.6 时省略二阶域翘曲，< 0.85 时省略织纹噪声（丝带构图不变）
  vec2 r = q;
  if (u_detail >= 0.6) {
    r = vec2(
      fbm(p * 1.75 + 1.85 * q + vec2(1.7, 9.2) + vec2(t * 0.36, -t * 0.22)),
      fbm(p * 1.75 + 1.85 * q + vec2(8.3, 2.8) + vec2(-t * 0.28, t * 0.34))
    );
  }
  float weave = u_detail >= 0.85 ? noise(p * 3.2 + 1.4 * r) : 0.55;

  // ─── 丝带 1（主丝绸折痕）：自左下偏低斜掠向右上，形成电影主光脊线 ───
  float curve1 =
    0.42 + 0.34 * smoothstep(0.0, 1.0, uv.x)
    + 0.085 * sin(uv.x * 3.6 - t * 1.15 + q.x * 1.8)
    + 0.045 * cos(uv.x * 6.4 + t * 0.8 + r.y * 1.5)
    + (q.y - 0.5) * 0.14;
  float d1 = uv.y - curve1;
  vec3 fold1 = silkFold(d1, 36.0, 5.4);
  // 棱镜色散微偏移：冰川青（上沿）与玫瑰霞光（下沿微偏）
  float dispIce1 = exp(-abs(d1 - 0.008) * 32.0);
  float dispRose1 = exp(-abs(d1 + 0.011) * 26.0);

  // ─── 丝带 2（副丝绸折痕）：自左上高处俯冲向中右，承载微暖 Dawn Rose 与 Nebula 层次 ───
  float curve2 =
    0.86 - 0.38 * smoothstep(0.05, 0.98, uv.x)
    + 0.075 * cos(uv.x * 3.1 + t * 0.95 + r.x * 1.6)
    + (r.y - 0.5) * 0.13;
  float d2 = curve2 - uv.y;
  vec3 fold2 = silkFold(d2, 30.0, 5.8);
  float dispRose2 = exp(-abs(d2 - 0.009) * 24.0);

  // ─── 丝带 3（冰川青远景丝线）：轻盈掠过中下部，供卡片玻璃折射出冷冽冰晶锋线 ───
  float curve3 =
    0.22 + 0.16 * sin(uv.x * 2.5 + 0.8 - t * 0.72)
    + 0.05 * cos(uv.x * 5.2 + q.x * 2.2)
    + (q.x - 0.5) * 0.10;
  float d3 = uv.y - curve3;
  vec3 fold3 = silkFold(d3, 42.0, 7.2);

  // 丝带沿横轴的镜头渐隐（避免硬切在屏幕边缘）
  float env1 = smoothstep(-0.08, 0.24, uv.x) * smoothstep(1.12, 0.72, uv.x);
  float env2 = smoothstep(-0.05, 0.30, uv.x) * smoothstep(1.08, 0.66, uv.x);
  float env3 = smoothstep(0.04, 0.38, uv.x) * smoothstep(1.06, 0.74, uv.x);

  // 克制的丝绸织纹调制（增强真实光学丝绸感，不糊）
  float silkTex = 0.76 + 0.36 * smoothstep(0.25, 0.85, weave);

  vec3 color;
  if (u_lightMode > 0.5) {
    // 浅色 / 液态玻璃主题：珍珠白底上的日光棱镜丝绸折痕 + 锐利白金高光脊
    vec3 col = u_bg;

    // 柔和基底大气光晕（极克制，保留珍珠白留白呼吸）
    float softBg = clamp((fold1.z * 0.42 + fold2.z * 0.38 + fold3.z * 0.28) * u_intensity, 0.0, 0.65);
    vec3 bodyTint = mix(u_c1, u_c2, smoothstep(0.15, 0.85, uv.x));
    col = mix(col, bodyTint, softBg * 0.52);

    // 丝带 1：Morning Aurora → Daylight Ice 立体丝绸折痕
    vec3 r1Color = mix(u_c2, u_c3, smoothstep(0.2, 0.85, uv.x + q.x * 0.2));
    col = mix(col, r1Color, clamp((fold1.z * 0.48 + fold1.y * 0.42) * env1 * silkTex * u_intensity, 0.0, 0.72));

    // 丝带 2：Dawn Rose 晨曦玫瑰棱镜丝带（冷暖呼应）
    vec3 r2Color = mix(u_c6, u_c1, 0.28 + 0.25 * r.x);
    col = mix(col, r2Color, clamp((fold2.z * 0.50 + fold2.y * 0.46) * env2 * silkTex * u_intensity, 0.0, 0.70));

    // 丝带 3：清冽 Daylight Ice 远景光带
    col = mix(col, u_c3, clamp((fold3.z * 0.34 + fold3.y * 0.36) * env3 * u_intensity, 0.0, 0.52));

    // 锐利日光镜面脊线与微玫瑰色散
    float razorTotal = (fold1.x * env1 * 0.52 + fold2.x * env2 * 0.40 + fold3.x * env3 * 0.32) * u_intensity;
    col = mix(col, u_c6, clamp(dispRose1 * env1 * 0.22 * u_intensity, 0.0, 0.32));
    col = mix(col, u_c5, clamp(razorTotal, 0.0, 0.72));
    color = col;
  } else {
    // 暗色主题（v16 氛围层）：近中性极夜炭墨底，Dawn Rose 玫瑰粉 × Daylight Ice 冰川青 × Frost 为绝对主光，蓝色仅极微量骨架
    vec3 col = u_bg;

    // 极克制的微暖玫瑰与冰川青远景大气辉光（不铺满屏，保持大片沉静炭墨呼吸）
    float topGlow = exp(-dot(uv - vec2(0.24, 0.90), uv - vec2(0.24, 0.90)) * 3.8);
    float rightGlow = exp(-dot(uv - vec2(0.80, 0.82), uv - vec2(0.80, 0.82)) * 4.2);
    col += u_c2 * topGlow * 0.065 * u_intensity;
    col += u_c3 * rightGlow * 0.055 * u_intensity;

    // 丝带 1（主丝绸折痕）：Daylight Ice 冰川青 + Frost 冰霜为主体，下沿渗入 Dawn Rose 玫瑰色散，仅极少量骨架衬底
    vec3 r1Body = mix(u_c1, u_c4, 0.86);
    col += r1Body * fold1.z * env1 * silkTex * 0.18 * u_intensity;
    col += u_c3 * (fold1.y * 0.48 + dispIce1 * 0.42) * env1 * silkTex * u_intensity;
    col += u_c5 * fold1.x * env1 * 0.54 * u_intensity;
    col += u_c6 * dispRose1 * env1 * 0.42 * u_intensity;

    // 丝带 2（冷暖主叙事折痕）：Dawn Rose 玫瑰粉丝绸拖尾 + 晨曦玫瑰亮脊
    vec3 r2Body = mix(u_c2, u_c6, 0.46 + 0.22 * r.y);
    col += r2Body * fold2.z * env2 * silkTex * 0.28 * u_intensity;
    col += u_c6 * (fold2.y * 0.52 + dispRose2 * 0.46) * env2 * silkTex * u_intensity;
    col += mix(u_c5, u_c6, 0.55) * fold2.x * env2 * 0.50 * u_intensity;

    // 丝带 3（远景 Frost 细丝）：轻柔掠过下方，给玻璃主机卡底部提供微妙冷暖折射
    col += mix(u_c4, u_c2, 0.35) * fold3.z * env3 * silkTex * 0.13 * u_intensity;
    col += u_c4 * fold3.y * env3 * 0.34 * u_intensity;
    col += u_c3 * fold3.x * env3 * 0.36 * u_intensity;

    // 轻柔高光防过曝滚降（电影胶片 shoulder tone-mapping）
    color = col / (vec3(1.0) + col * 0.32);
  }

  gl_FragColor = vec4(color, 1.0);
}
`;
