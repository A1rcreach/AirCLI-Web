import { describe, expect, it } from "vitest";
import { DEFAULT_RETENTION_POLICY, summarizeRetentionPolicy, validateRetentionPolicy } from "./index";

describe("primitive/retention", () => {
  it("validates retention policy invariants", () => {
    expect(validateRetentionPolicy(DEFAULT_RETENTION_POLICY)).toBeNull();
    expect(validateRetentionPolicy({ ...DEFAULT_RETENTION_POLICY, keep_last: 0 })).not.toBeNull();
    expect(validateRetentionPolicy({ ...DEFAULT_RETENTION_POLICY, min_keep: 0 })).not.toBeNull();
    expect(validateRetentionPolicy({ ...DEFAULT_RETENTION_POLICY, daily: -1 })).not.toBeNull();
  });

  it("formats concise GFS summaries", () => {
    expect(summarizeRetentionPolicy(DEFAULT_RETENTION_POLICY, "zh-CN")).toBe("最近 7 · 7 日 · 4 周 · 6 月");
    expect(summarizeRetentionPolicy(DEFAULT_RETENTION_POLICY, "en")).toBe("last 7 · 7d · 4w · 6m");
  });
});
