import type { ControlTransport } from "../../control";
import type { SshdResult, SshdSetParams } from "../../contract/contract";

export type HostSshdState = SshdResult;

export interface SshdSource {
  show(signal?: AbortSignal): Promise<HostSshdState>;
  set(p: SshdSetParams): Promise<void>;
}

export function createControlSshdSource(transport: ControlTransport): SshdSource {
  return {
    async show(signal) {
      const { result } = await transport.call("sshd.show", {}, { signal });
      return { settings: result?.settings ?? {}, managed: result?.managed ?? {} };
    },
    async set(p) {
      await transport.call("sshd.set", p);
    },
  };
}

declare module "../../ports/sources-context" {
  interface AppSourceRegistry {
    sshd: SshdSource;
  }
}
