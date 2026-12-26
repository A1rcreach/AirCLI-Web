import { resolveBootstrapLocale } from "./catalog-registry";
import type { Locale } from "./locale-types";

/** 与界面 ui.locale 同一条规则：已选语言优先，auto 再按浏览器；设置尚未生效时跟外观偏好。 */
export function currentUiLocale(): Locale {
  return resolveBootstrapLocale();
}
