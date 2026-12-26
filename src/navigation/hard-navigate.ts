/** 整页跳转：会话变化（登录、登出）时用，让所有按身份缓存的状态随页面一起重建。站内软跳转用 useNavigation。 */
export function hardNavigate(href: string) {
  window.location.replace(href);
}
