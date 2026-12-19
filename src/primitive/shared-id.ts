/** 生成同一对象不同部位的 layoutId：sharedId("service", name, "surface") */
export function sharedId(scope: string, key: string, part: string): string {
  return scope + ":" + key + ":" + part;
}
