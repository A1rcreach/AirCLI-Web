/**
 * 字面量只读数组成员检查与类型窄化：替代 `(LIST as readonly string[]).includes(value)`。
 */
export function includesLiteral<const T extends readonly string[]>(list: T, value: unknown): value is T[number] {
  if (typeof value !== "string") return false;
  for (let i = 0; i < list.length; i++) {
    if (list[i] === value) return true;
  }
  return false;
}
