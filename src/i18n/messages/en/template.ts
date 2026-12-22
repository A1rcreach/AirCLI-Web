import { template as templateZh } from "../zh-CN/template";

export const template: Record<keyof typeof templateZh, string> = {
  "template.title": "New managed template for a built-in role",
  "template.body": "Built-in role {role} has a new managed template; v{version} is still in effect. Nothing is applied automatically; review the diff on the roles page and decide whether to reset, or ignore this version.",
  "template.added": "A reset adds:",
  "template.dropped": "A reset drops:",
  "template.none": "none",
  "template.review": "Review on roles page",
  "template.dismiss": "Ignore this version",
};
