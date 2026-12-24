import { describe, expect, it } from "vitest";
import { isFatalSseProbeError } from "./sse";
import { ControlError } from "./transport";

describe("isFatalSseProbeError", () => {
  it("识别 401 / 403 / AIR-DENIED / contractMismatch，忽略普通错误", () => {
    expect(isFatalSseProbeError(new ControlError(401, "u", null, null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(403, "f", null, null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(403, "d", "AIR-DENIED", null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(409, "m", "AIR-CONTRACT", null, null))).toBe(true);
    expect(isFatalSseProbeError(new ControlError(500, "x", "AIR-INTERNAL", null, null))).toBe(false);
    expect(isFatalSseProbeError(new Error("401"))).toBe(false);
    expect(isFatalSseProbeError(null)).toBe(false);
  });
});
