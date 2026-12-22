import { contract as contractZh } from "../zh-CN/contract";

export const contract: Record<keyof typeof contractZh, string> = {
  "contract.checking": "Connecting to the control service…",
  "contract.mismatch.eyebrow": "API contract mismatch",
  "contract.mismatch.title": "This page and the control service are different versions",
  "contract.mismatch.connect": "This page was built against another API contract than the control service now running. It stopped loading so that it sends nothing the control service cannot understand.",
  "contract.mismatch.request": "The control service just refused a request from this page: it was upgraded (or rolled back) and no longer speaks the contract this page was built against. The page is paused so it sends nothing the service cannot understand; unsaved input will be lost.",
  "contract.mismatch.refresh": "Reloading loads the page that matches the control service.",
  "contract.mismatch.persist": "If this persists after reloading, the page embedded in the control service was not built against its contract: rebuild the console and sync it with websync.",
  "contract.ours": "Page contract",
  "contract.theirs": "Control service contract",
  "contract.reload": "Reload page",
  "contract.offline.eyebrow": "Connection",
  "contract.offline.title": "Cannot reach the control service",
  "contract.offline.desc": "Opening the page first checks the API contract with the control service (GET /api/contract), and that got no answer. Make sure the control service is running and reachable, then retry.",
  "contract.retry": "Retry",
};
