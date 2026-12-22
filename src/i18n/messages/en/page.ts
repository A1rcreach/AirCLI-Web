import { page as pageZh } from "../zh-CN/page";

export const page: Record<keyof typeof pageZh, string> = {
  "page.planned": "Planned information structure",
  "page.planned.waits": "This part ships once backend batch {batch} provides its endpoints; only the planned structure is shown for now.",
  "page.planned.unscheduled": "The backend has no endpoint for this yet and it is not scheduled in any batch; only the planned structure is shown.",
  "page.notFound": "Page not found",
  "page.error.title": "Something went wrong",
  "page.error.body": "This page failed while rendering or loading. Retry; if it keeps failing, give the details and request ID below to an admin.",
  "page.error.offline": "The control service is unreachable. Retry once the connection is back.",
  "page.error.retry": "Retry",
  "page.notFound.back": "Back to home",
  "page.notFound.hint": "This address does not exist, or you are not allowed to open it.",
  "page.error.diagnostics": "Technical diagnostics",
};
