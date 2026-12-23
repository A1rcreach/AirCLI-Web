import type { Step } from "../../contract/contract";
import { includesLiteral } from "../../primitive/includes-literal";

/** Desired 可提交的计划意图（与后端 api.Intent / plan 步骤一致）。 */
export const DESIRED_INTENTS = [
  "service.start",
  "service.stop",
  "service.restart",
  "service.reload",
  "service.enable",
  "service.disable",
  "service.register",
  "service.forget",
  "service.backup",
  "service.ext",
  "unit.dropin.apply",
  "unit.dropin.remove",
  "runtime.start",
  "process.stop",
  "host.user.ensure",
  "host.user.remove",
  "host.group.ensure",
  "host.group.remove",
  "host.group.member",
  "host.sudoers.put",
  "ssh.keys.apply",
  "ssh.keys.generate",
  "ssh.keys.cleanup",
  "secret.version.seal",
  "secret.version.remove",
  "cred.seal",
  "sshd.fragment.apply",
  "linkca.issue",
  "linkca.revoke",
  "cert.key.import",
  "cert.install",
  "cert.remove",
] as const;

export type DesiredIntent = (typeof DESIRED_INTENTS)[number];

export type DesiredStepDraft = {
  intent: string;
  target: string;
  expect: string;
  /** 原始 JSON 文本；空表示不带 payload */
  payloadText: string;
};

export function emptyDesiredStep(): DesiredStepDraft {
  return { intent: "service.stop", target: "", expect: "", payloadText: "" };
}

export type StepValidationIssue = { index: number; message: string };

/** 校验 Desired 步骤草稿；返回问题列表（含步骤序号，从 1 起便于展示）。 */
export function validateDesiredSteps(steps: readonly DesiredStepDraft[]): StepValidationIssue[] {
  const issues: StepValidationIssue[] = [];
  if (steps.length === 0) {
    issues.push({ index: 0, message: "at least one step required" });
    return issues;
  }
  steps.forEach((s, i) => {
    const n = i + 1;
    if (!s.intent.trim()) {
      issues.push({ index: n, message: "intent required" });
    } else if (!includesLiteral(DESIRED_INTENTS, s.intent.trim())) {
      issues.push({ index: n, message: "unknown intent: " + s.intent.trim() });
    }
    if (!s.target.trim()) {
      issues.push({ index: n, message: "target required" });
    }
    if (s.payloadText.trim()) {
      try {
        JSON.parse(s.payloadText);
      } catch {
        issues.push({ index: n, message: "payload must be valid JSON" });
      }
    }
  });
  return issues;
}

export function draftsToSteps(steps: readonly DesiredStepDraft[]): Step[] {
  return steps.map((s) => {
    const step: Step = { intent: s.intent.trim(), target: s.target.trim() };
    if (s.expect.trim()) step.expect = s.expect.trim();
    if (s.payloadText.trim()) step.payload = JSON.parse(s.payloadText) as unknown;
    return step;
  });
}

export function stepsToIntentsJson(steps: readonly DesiredStepDraft[]): string {
  return JSON.stringify(draftsToSteps(steps));
}

/** 从已有 intents_json 解析为草稿（失败返回 null）。 */
export function parseIntentsJson(raw: string): DesiredStepDraft[] | null {
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return null;
    return v.map((item) => {
      const o = item as Record<string, unknown>;
      const payload = o.payload;
      return {
        intent: typeof o.intent === "string" ? o.intent : "",
        target: typeof o.target === "string" ? o.target : "",
        expect: typeof o.expect === "string" ? o.expect : "",
        payloadText: payload === undefined ? "" : JSON.stringify(payload, null, 2),
      };
    });
  } catch {
    return null;
  }
}
