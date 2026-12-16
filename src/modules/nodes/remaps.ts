import type { NodeRestoreRemap } from "../../contract/contract";

export type RemapDraft = {
  run_as_user: string;
  run_as_group: string;
  path_from: string;
  path_to: string;
  port_from: string;
  port_to: string;
};

export function emptyRemap(): RemapDraft {
  return { run_as_user: "", run_as_group: "", path_from: "", path_to: "", port_from: "0", port_to: "0" };
}

export type RemapValidationIssue = { index: number; message: string };

/** 与后端 RequireRestoreRemaps 对齐的前端校验。 */
export function validateRemaps(remaps: readonly RemapDraft[]): RemapValidationIssue[] {
  const issues: RemapValidationIssue[] = [];
  if (remaps.length === 0) {
    issues.push({ index: 0, message: "at least one remap required" });
    return issues;
  }
  let hasUser = false;
  let hasGroup = false;
  remaps.forEach((r, i) => {
    const n = i + 1;
    if (r.run_as_user.trim()) hasUser = true;
    if (r.run_as_group.trim()) hasGroup = true;
    const pf = r.path_from.trim();
    const pt = r.path_to.trim();
    if (pf && !pt) issues.push({ index: n, message: "path_to required when path_from set" });
    if (pt && !pf) issues.push({ index: n, message: "path_from required when path_to set" });
    const from = Number(r.port_from) || 0;
    const to = Number(r.port_to) || 0;
    if (from !== 0 && to === 0) issues.push({ index: n, message: "port_to required when port_from set" });
    if (to !== 0 && from === 0) issues.push({ index: n, message: "port_from required when port_to set" });
  });
  if (!hasUser) issues.push({ index: 0, message: "run_as_user required in remaps" });
  if (!hasGroup) issues.push({ index: 0, message: "run_as_group required in remaps" });
  return issues;
}

export function draftsToRemaps(remaps: readonly RemapDraft[]): NodeRestoreRemap[] {
  return remaps.map((r) => ({
    run_as_user: r.run_as_user.trim(),
    run_as_group: r.run_as_group.trim(),
    path_from: r.path_from.trim(),
    path_to: r.path_to.trim(),
    port_from: Number(r.port_from) || 0,
    port_to: Number(r.port_to) || 0,
  }));
}
