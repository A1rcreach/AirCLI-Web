import { useAvailability } from "../../access";
import { useHostQuery, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { defaultOnly, type ServiceRoot } from "./roots";

/**
 * 新建与收养表单用的服务根：管理员读得到根列表（service.discovery.config.get）；读不到的人只有“默认根”占位（名字与路径都不知道，不写 home，由后端放进默认根）。
 * 还在读时为 null。
 */
export function useServiceRoots(): readonly ServiceRoot[] | null {
  const a = useAvailability("service.discovery.config.get");
  const source = useSources().services;
  const allowed = a.state === "available";
  const roots = useHostQuery(
    (n) => queryKeys.host.services.rootsIfAllowed(n, allowed),
    (signal) => (allowed ? source.roots(signal) : Promise.resolve([defaultOnly])),
  );
  if (a.state === "pending") return null;
  return roots.isError ? [defaultOnly] : (roots.data ?? null);
}
