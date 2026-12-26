import { installChunkRecovery } from "../runtime/chunk-recovery";
import { bootstrapI18n } from "../i18n/bootstrap";

/**
 * 应用启动前安装不可逆副作用守卫，并并行就绪当前语言词典与契约 messages。
 * 返回值：卸载 chunk 自愈监听；i18n 就绪 Promise 供入口在首屏渲染前 await。
 */
export function bootstrapApp(): { readonly dispose: () => void; readonly whenReady: Promise<void> } {
  const dispose = installChunkRecovery();
  const whenReady = bootstrapI18n().then(() => undefined);
  return { dispose, whenReady };
}
