import type { ReactNode } from "react";
import { OrbitalLoader } from "../../brand";
import { ErrorCallout } from "./ErrorCallout";
import { useI18n } from "../../i18n/i18n-context";

export interface ResourceState<T> {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data: T | undefined;
  reload: () => void;
}

/** 按读取状态渲染：加载中采用品牌 L2 轨道星芒加载器、失败（无旧数据时）出错说明、成功渲染内容。失败但有旧数据时继续显示旧数据并在上方提示。 */
export function ResourceView<T>({ resource, skeleton, children }: { resource: ResourceState<T>; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  const { t } = useI18n();
  if (resource.isPending) {
    return (
      <>
        {skeleton ?? (
          <div className="flex min-h-40 items-center justify-center rounded-xl border border-line-subtle bg-surface/40 py-10">
            <OrbitalLoader size={44} label={t("common.loading")} />
          </div>
        )}
      </>
    );
  }
  if (resource.isError) {
    if (resource.data === undefined) return <ErrorCallout error={resource.error} onRetry={resource.reload} />;
    return (
      <>
        <ErrorCallout error={resource.error} onRetry={resource.reload} />
        <div className="mt-4">{children(resource.data)}</div>
      </>
    );
  }
  return <>{resource.data === undefined ? null : children(resource.data)}</>;
}
