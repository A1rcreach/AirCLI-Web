import { events as eventsZh } from "../zh-CN/events";

export const events: Record<keyof typeof eventsZh, string> = {
  "events.reconnecting": "Live updates interrupted, reconnecting…",
  "events.ended": "Live updates ended",
  "events.error": "Live updates error",
};
