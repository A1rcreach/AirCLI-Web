import { status as statusZh } from "../zh-CN/status";

export const status: Record<keyof typeof statusZh, string> = {
  "status.control": "Control service",
  "status.connected": "Connected",
  "status.readOnly": "Read-only mode",
  "status.events": "Events",
  "status.live": "Live",
  "status.connecting": "Connecting",
  "status.reconnecting": "Reconnecting",
  "status.ended": "Ended",
  "status.error": "Error",
  "status.target": "Target"
};
