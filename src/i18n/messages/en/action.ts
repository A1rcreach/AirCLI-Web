import { action as actionZh } from "../zh-CN/action";

export const action: Record<keyof typeof actionZh, string> = {
  "action.failed": "The action did not complete",
  "action.copy": "Copy",
  "action.copied": "Copied",
  "action.create": "Create",
  "action.cancel": "Cancel",
  "action.save": "Save",
  "action.delete": "Delete",
  "action.revoke": "Revoke",
  "action.done": "Done",
};
