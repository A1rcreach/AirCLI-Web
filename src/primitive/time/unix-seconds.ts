/**
 * Unix 秒时间戳（品牌类型）：后端契约里的 created_at / expires_at / not_after / granted_at / ts 等一律是 Unix 秒。
 * 只有经这里的构造器才能得到 UnixSeconds，避免把 JS 毫秒（Date.now()、Date.parse()）当成秒传给格式化函数，
 * 或把秒再乘 1000 当成毫秒。零运行时开销：运行时就是普通 number。
 */
export type UnixSeconds = number & { readonly __unit: "UnixSeconds" };

/** 把一个已知是 Unix 秒的数值标记为 UnixSeconds（契约字段、测试夹具）。 */
export function unixSeconds(value: number): UnixSeconds {
  return value as UnixSeconds;
}

/** 当前时刻（Unix 秒）。渲染里用 useNow，这里给事件处理与非组件代码。 */
export function nowUnixSeconds(): UnixSeconds {
  return unixSeconds(Math.floor(Date.now() / 1000));
}

/** JS 毫秒时间戳（Date.now() / Date#getTime() / Date.parse()）→ Unix 秒。 */
export function fromUnixMillis(ms: number): UnixSeconds {
  return unixSeconds(Math.floor(ms / 1000));
}

/** Unix 秒 → JS 毫秒时间戳（构造 Date 用）。 */
export function toUnixMillis(sec: UnixSeconds): number {
  return sec * 1000;
}
