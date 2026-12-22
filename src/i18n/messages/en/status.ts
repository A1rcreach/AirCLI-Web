import { status as statusZh } from "../zh-CN/status";

export const status: Record<keyof typeof statusZh, string> = {
  "status.control": "Control service",
  "status.agent": "Host agent",
  "status.connected": "Connected",
  "status.readOnly": "Read-only mode",
  "status.roles": "Roles",
  "status.version": "Version {version}",
  "status.events": "Events",
  "status.live": "Live",
  "status.connecting": "Connecting",
  "status.reconnecting": "Reconnecting",
  "status.target": "Target",
};
