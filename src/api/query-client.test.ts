import { describe, expect, it } from "vitest";
import { ControlError } from "../control";
import { createAppQueryClient } from "./query-client";

async function attempts(status: number): Promise<number> {
  const qc = createAppQueryClient();
  let calls = 0;
  await qc
    .fetchQuery({
      queryKey: ["retry-probe", status],
      retryDelay: 0,
      queryFn: async () => {
        calls += 1;
        throw new ControlError(status, "probe", null, null, null);
      },
    })
    .catch(() => undefined);
  return calls;
}

describe("查询重试策略", () => {
  it.each([400, 401, 403, 404, 409, 422, 429, 501])("HTTP %i 只请求 1 次，不重试", async (status) => {
    expect(await attempts(status)).toBe(1);
  });

  it.each([500, 502, 503])("HTTP %i 这类 5xx 仍重试一次", async (status) => {
    expect(await attempts(status)).toBe(2);
  });
});
