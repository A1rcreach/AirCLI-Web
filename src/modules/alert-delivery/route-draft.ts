import type { NotifyMatcherSpec, NotifyRouteInfo } from "../../contract/contract";
import { validateMatchers } from "../../components/composite/matcher-validation";
import { parseStrictInt, validateEntityName } from "./model";

export const MAX_GROUP_WAIT_SEC = 3600;
export const MAX_REPEAT_OR_ESCALATE_SEC = 86400 * 7;

export interface RouteDraft {
  name: string;
  priorityText: string;
  enabled: boolean;
  matchers: readonly NotifyMatcherSpec[];
  channelIds: readonly string[];
  continueChain: boolean;
  groupByText: string;
  groupWaitText: string;
  repeatIntervalText: string;
  escalateAfterText: string;
  escalateChannelIds: readonly string[];
}

export function emptyRouteDraft(): RouteDraft {
  return {
    name: "",
    priorityText: "100",
    enabled: true,
    matchers: [],
    channelIds: [],
    continueChain: false,
    groupByText: "",
    groupWaitText: "30",
    repeatIntervalText: "3600",
    escalateAfterText: "0",
    escalateChannelIds: [],
  };
}

export function routeToDraft(r: NotifyRouteInfo): RouteDraft {
  return {
    name: r.name,
    priorityText: String(r.priority),
    enabled: r.enabled,
    matchers: r.matchers,
    channelIds: r.channel_ids,
    continueChain: r.continue_chain,
    groupByText: (r.group_by ?? []).join(", "),
    groupWaitText: String(r.group_wait_sec),
    repeatIntervalText: String(r.repeat_interval_sec),
    escalateAfterText: String(r.escalate_after_sec ?? 0),
    escalateChannelIds: r.escalate_channel_ids ?? [],
  };
}

export interface RouteDraftCheck {
  nameErr: ReturnType<typeof validateEntityName>;
  priorityVal: number | null;
  groupWaitVal: number | null;
  repeatIntervalVal: number | null;
  escalateAfterVal: number | null;
  priorityInvalid: boolean;
  groupWaitInvalid: boolean;
  repeatIntervalInvalid: boolean;
  escalateAfterInvalid: boolean;
  channelsMissing: boolean;
  escalateChannelsMissing: boolean;
  isValid: boolean;
}

/** 路由草稿的字段级校验（与原 RoutesTab 内联校验逐项一致） */
export function checkRouteDraft(draft: RouteDraft): RouteDraftCheck {
  const nameErr = validateEntityName(draft.name);
  const priorityVal = parseStrictInt(draft.priorityText);
  const groupWaitVal = parseStrictInt(draft.groupWaitText);
  const repeatIntervalVal = parseStrictInt(draft.repeatIntervalText);
  const escalateAfterVal = parseStrictInt(draft.escalateAfterText);
  const matcherErrors = validateMatchers(draft.matchers);

  const priorityInvalid = priorityVal === null;
  const groupWaitInvalid = groupWaitVal === null || groupWaitVal < 0 || groupWaitVal > MAX_GROUP_WAIT_SEC;
  const repeatIntervalInvalid =
    repeatIntervalVal === null || repeatIntervalVal < 0 || repeatIntervalVal > MAX_REPEAT_OR_ESCALATE_SEC;
  const escalateAfterInvalid =
    escalateAfterVal === null || escalateAfterVal < 0 || escalateAfterVal > MAX_REPEAT_OR_ESCALATE_SEC;
  const channelsMissing = draft.channelIds.length === 0;
  const escalateChannelsMissing =
    escalateAfterVal !== null && escalateAfterVal > 0 && draft.escalateChannelIds.length === 0;

  const isValid =
    !nameErr &&
    !priorityInvalid &&
    !groupWaitInvalid &&
    !repeatIntervalInvalid &&
    !escalateAfterInvalid &&
    !channelsMissing &&
    !escalateChannelsMissing &&
    matcherErrors.length === 0;

  return {
    nameErr,
    priorityVal,
    groupWaitVal,
    repeatIntervalVal,
    escalateAfterVal,
    priorityInvalid,
    groupWaitInvalid,
    repeatIntervalInvalid,
    escalateAfterInvalid,
    channelsMissing,
    escalateChannelsMissing,
    isValid,
  };
}
