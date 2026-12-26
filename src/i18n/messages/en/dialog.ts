import { dialog as dialogZh } from "../zh-CN/dialog";

export const dialog: Record<keyof typeof dialogZh, string> = {
  "dialog.close": "Close",
  "dialog.cancel": "Cancel",
  "dialog.unsavedTitle": "Unsaved changes",
  "dialog.unsavedDescription": "Closing will discard your unsaved changes. Discard anyway?",
  "dialog.keepEditing": "Keep editing",
  "dialog.discard": "Discard changes",
};
