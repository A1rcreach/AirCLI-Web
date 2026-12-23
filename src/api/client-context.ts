import { createContext, useContext } from "react";
import type { OpName, OpParams, OpResults } from "../contract/contract";
import type { ControlCallOptions, ControlTransport, SessionChannel, TelemetryStream } from "../control";

export interface AppClient {
  transport: ControlTransport;
  sessionChannel: SessionChannel;
  telemetry: TelemetryStream;
  /** 类型安全的 RPC 调用封装 */
  call<K extends OpName>(op: K, params?: OpParams[K], options?: ControlCallOptions): Promise<OpResults[K]>;
}

export function createAppClient(transport: ControlTransport, sessionChannel: SessionChannel, telemetry: TelemetryStream): AppClient {
  return {
    transport,
    sessionChannel,
    telemetry,
    async call<K extends OpName>(op: K, params?: OpParams[K], options?: ControlCallOptions): Promise<OpResults[K]> {
      const { result } = await transport.call<OpResults[K]>(op, params ?? {}, options);
      return result;
    },
  };
}

export const AppClientContext = createContext<AppClient | null>(null);

export function useAppClient(): AppClient {
  const ctx = useContext(AppClientContext);
  if (!ctx) throw new Error("useAppClient must be used within AppClientProvider");
  return ctx;
}
