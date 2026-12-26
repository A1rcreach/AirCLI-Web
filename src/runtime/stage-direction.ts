import { useSyncExternalStore } from "react";
import {
  getStageDirection,
  subscribeStageDirection,
  type StageDirection,
} from "../primitive/stage-direction";

export function useStageDirection(): StageDirection {
  return useSyncExternalStore(subscribeStageDirection, getStageDirection, () => 0);
}
