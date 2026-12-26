import { contract as contractZh } from "../zh-CN/contract";

export const contract: Record<keyof typeof contractZh, string> = {
  "contract.checking": "Connecting to the control service…",
  "contract.mismatch.eyebrow": "Version sync",
  "contract.mismatch.title": "The console has been updated",
  "contract.mismatch.connect": "This page and the running control service are different versions. Reload to open the matching console.",
  "contract.mismatch.request": "The service has moved to a new version. Reload to sync the latest console; unsaved edits will not be kept.",
  "contract.mismatch.persist": "If this persists after reloading, the page embedded in the control service was not built against its contract: rebuild the console and sync it with websync.",
  "contract.ours": "This page",
  "contract.theirs": "Control service",
  "contract.reload": "Reload page",
  "contract.details": "Technical details",
  "contract.copy": "Copy",
  "contract.copied": "Copied",
  "contract.offline.eyebrow": "Connection lost",
  "contract.offline.title": "Cannot reach the control service",
  "contract.offline.desc": "The version check could not finish while opening the page. Make sure the control service is running and reachable, then retry.",
  "contract.retry": "Retry",
};
