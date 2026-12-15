import { createContext, useContext } from "react";
import type { Support } from "./source";
import type { ServiceDetail } from "./source";
import type { TimedSample } from "./model";

/** 详情外框与各标签页之间的约定：外框读一次 service.show 并定时重读，资源采样也在外框里跑（切标签页不丢趋势）。 */
export interface ServiceDetailLink {
  detail: ServiceDetail;
  reload: () => void;
  stats: { samples: readonly TimedSample[]; error: unknown; support: Support };
}

export const ServiceDetailContext = createContext<ServiceDetailLink | null>(null);

export function useServiceDetail(): ServiceDetailLink {
  const link = useContext(ServiceDetailContext);
  if (!link) throw new Error("服务标签页必须渲染在服务详情内");
  return link;
}
