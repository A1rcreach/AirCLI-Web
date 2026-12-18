import type { ReactNode } from "react";
import { ErrorCallout } from "./ErrorCallout";
import { Skeleton } from "../base/Skeleton";
import { useI18n } from "../../i18n/i18n-context";

export interface ResourceState<T> {
  isPending: boolean;
  isError: boolean;
  error: unknown;
  data: T | undefined;
  reload: () => void;
}

/** 按读取状态渲染：加载中骨架屏、失败（无旧数据时）出错说明、成功渲染内容。失败但有旧数据时继续显示旧数据并在上方提示。 */
export function ResourceView<T>({ resource, skeleton, children }: { resource: ResourceState<T>; skeleton?: ReactNode; children: (data: T) => ReactNode }) {
  const { t } = useI18n();
  if (resource.isPending) return <>{skeleton ?? <DefaultSkeleton label={t("common.loading")} />}</>;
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

function DefaultSkeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label={label}>
      {Array.from({ length: 6 }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}
