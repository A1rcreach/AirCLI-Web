import { describe, expect, it } from "vitest";
import {
  draftsToSteps,
  emptyDesiredStep,
  parseIntentsJson,
  stepsToIntentsJson,
  validateDesiredSteps,
} from "./desired-steps";

describe("desired-steps", () => {
  it("拒绝空步骤与缺字段", () => {
    expect(validateDesiredSteps([])).toEqual([{ index: 0, message: "at least one step required" }]);
    expect(validateDesiredSteps([{ ...emptyDesiredStep(), intent: "", target: "" }]).map((x) => x.message)).toEqual([
      "intent required",
      "target required",
    ]);
  });

  it("拒绝未知意图与非法 payload", () => {
    const badIntent = validateDesiredSteps([{ intent: "no.such", target: "web", expect: "", payloadText: "" }]);
    expect(badIntent[0]?.message).toMatch(/^unknown intent/);
    const badPayload = validateDesiredSteps([{ intent: "service.stop", target: "web", expect: "", payloadText: "{oops" }]);
    expect(badPayload.some((x) => x.message.includes("payload"))).toBe(true);
  });

  it("序列化为步骤数组 JSON", () => {
    const json = stepsToIntentsJson([
      { intent: "service.stop", target: "web", expect: "inactive", payloadText: "" },
      { intent: "service.start", target: "web", expect: "", payloadText: '{"policy":"manual"}' },
    ]);
    expect(JSON.parse(json)).toEqual([
      { intent: "service.stop", target: "web", expect: "inactive" },
      { intent: "service.start", target: "web", payload: { policy: "manual" } },
    ]);
    expect(draftsToSteps([{ intent: "service.stop", target: " web ", expect: "", payloadText: "" }])).toEqual([
      { intent: "service.stop", target: "web" },
    ]);
  });

  it("解析 intents_json；非数组返回 null", () => {
    expect(parseIntentsJson('{"example":true}')).toBeNull();
    const steps = parseIntentsJson('[{"intent":"service.stop","target":"web"}]');
    expect(steps).toEqual([{ intent: "service.stop", target: "web", expect: "", payloadText: "" }]);
  });
});
