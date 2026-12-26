/** 滚动区登记给路由器的滚动恢复：ScrollRegion 只拿到这组属性，不知道路由库。 */
export function scrollRestorationProps(id: string | undefined): Record<string, string> {
  return id ? { "data-scroll-restoration-id": id } : {};
}
