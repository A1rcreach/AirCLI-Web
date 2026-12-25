import { ruleText, type FiringAlert } from "./series";

export function sortAlerts(all: readonly FiringAlert[]): FiringAlert[] {
  return [...all].sort((a, b) => a.since - b.since || a.service.localeCompare(b.service) || ruleText(a.rule).localeCompare(ruleText(b.rule)));
}
