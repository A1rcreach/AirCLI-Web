import { confirm as confirmZh } from "../zh-CN/confirm";

export const confirm: Record<keyof typeof confirmZh, string> = {
  "confirm.typePrompt": "Type the name below to confirm:",
  "confirm.typeMismatch": "The typed name does not match",
  "confirm.typeWord": "confirm",
  "confirm.hold": "Hold to confirm",
  "confirm.holdHint": "Hold for {seconds}s to confirm; release to cancel. Keyboard: hold Space or Enter.",
  "confirm.holding": "Keep holding…",
  "confirm.done": "Confirmed",
  "confirm.cancel": "Cancel",
  "confirm.ok": "Confirm",
};
