import { installChunkRecovery } from "../runtime/chunk-recovery";

/** 应用启动前安装不可逆副作用守卫（如 Vite 动态 chunk 失效自愈监听）。 */
export function bootstrapApp(): () => void {
  return installChunkRecovery();
}
