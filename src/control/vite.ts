import type { Plugin } from "vite";
import { fingerprint } from "../contract/catalog/fingerprint.ts";

/** 产物根目录里的契约指纹文件名（后端 tools/websync 的 FingerprintFile） */
export const FINGERPRINT_FILE = "contract-fingerprint.txt";

/**
 * 契约指纹的构建插件：在产物根目录写出 contract-fingerprint.txt，内容是构建所用 src/contract/contract.ts 的指纹（64 位十六进制加换行）。
 * 后端 websync 同步产物前比对它和自己的 contract.Fingerprint，不一致就拒绝。
 */
export function contractVitePlugin(): Plugin {
  return {
    name: "airctl-contract-fingerprint",
    apply: "build",
    generateBundle() {
      this.emitFile({ type: "asset", fileName: FINGERPRINT_FILE, source: fingerprint + "\n" });
    },
  };
}
