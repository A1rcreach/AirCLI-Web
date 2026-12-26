import { createContext, useContext } from "react";

/** AccessFieldset 给组内控件的不可用原因；不在组内时为 undefined。 */
export const FieldsetReasonContext = createContext<string | undefined>(undefined);

export function useFieldsetReason(): string | undefined {
  return useContext(FieldsetReasonContext);
}
