type ContractMessages = typeof import("./messages").messages;

let cache: ContractMessages | undefined;
let inflight: Promise<ContractMessages> | undefined;

export type { ContractMessages };

export function getContractMessages(): ContractMessages | undefined {
  return cache;
}

/** 加载契约 messages 目录；首屏 bootstrap 与 backend-text 共用。 */
export function ensureContractMessages(): Promise<ContractMessages> {
  if (cache) return Promise.resolve(cache);
  if (inflight) return inflight;
  inflight = import("./messages")
    .then((mod) => {
      cache = mod.messages;
      inflight = undefined;
      return mod.messages;
    })
    .catch((error) => {
      inflight = undefined;
      throw error;
    });
  return inflight;
}

export function installContractMessagesForTests(messages: ContractMessages): void {
  cache = messages;
}

export function resetContractMessagesForTests(): void {
  cache = undefined;
  inflight = undefined;
}
