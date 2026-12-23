import type { ControlResponse, ControlTransport, ExtCallParams, ExtOpName, OpCallArgs, OpName, OpResults } from "../control";

export type FakeCallHandler = (op: OpName, params: unknown) => unknown | Promise<unknown>;

/** 测试用最小 ControlTransport 替身：统一实现契约泛型 call / callExt，避免各测试散落手写 stub 或 as unknown as。 */
export function createFakeTransport(
  onCall: FakeCallHandler = () => ({}),
  { authzRevision = 1, fingerprint = "test" }: { authzRevision?: number; fingerprint?: string } = {},
): ControlTransport {
  const invoke = async <K extends OpName>(op: K, params: unknown): Promise<ControlResponse<OpResults[K]>> => {
    const value = onCall(op, params);
    const result = (value instanceof Promise ? await value : value) as OpResults[K];
    return { result, authzRevision };
  };
  return {
    call: <K extends OpName>(op: K, ...args: OpCallArgs<K>) => invoke(op, args[0]),
    callExt: <K extends ExtOpName>(op: K, params: ExtCallParams) => invoke(op, params),
    login: async () => ({ account: "test", expiresAt: 0 }),
    logout: async () => undefined,
    contract: async () => fingerprint,
    fingerprint,
    onResponse: () => () => undefined,
  };
}
