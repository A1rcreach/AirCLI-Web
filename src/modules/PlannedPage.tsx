import type { ReactNode } from "react";
import { useI18n } from "../i18n/i18n-context";
import { Badge } from "../components/base/Badge";
import { Card, CardBody, CardHeader } from "../components/base/Card";
import { Skeleton } from "../components/base/Skeleton";
import { PageScaffold } from "../layout/PageScaffold";
import type { ModuleManifest } from "./module-manifest";

/** 路由占位：展示该页规划中的信息结构与骨架屏。业务实现时整页替换。 */
/** notice：页面顶部的待处理提示（如默认角色升级提示），由路由装配处传入 */
export function PlannedPage({ module, notice }: { module: ModuleManifest; notice?: ReactNode }) {
  const { t, locale } = useI18n();
  const title = t(module.titleKey);
  return (
    <PageScaffold
      title={title}
      description={t(module.descriptionKey)}
      eyebrow={t(`nav.group.${module.group}` as Parameters<typeof t>[0])}
      hero={module.id === "overview"}
      regionLabel={title}
      actions={<Badge tone="accent" dot>{t("page.planned")}</Badge>}
    >
      {notice}
      <p className="mb-5 text-sm text-fg-tertiary">{t("page.planned.note")}</p>
      <div className="grid grid-cols-1 gap-4 compact:grid-cols-2 wide:grid-cols-3">
        {(module.sections ?? []).map((section) => (
          <Card key={section.title.en} as="article" interactive>
            <CardHeader title={section.title[locale]} />
            <CardBody className="flex flex-col gap-3">
              <ul className="flex flex-col gap-1.5 text-sm text-fg-secondary">
                {section.items.map((item) => (
                  <li key={item.en} className="flex gap-2">
                    <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-accent-fg" />
                    {item[locale]}
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2 pt-1">
                <Skeleton className="h-3 w-4/5" />
                <Skeleton className="h-3 w-3/5" />
                <Skeleton className="h-16 w-full" />
              </div>
            </CardBody>
          </Card>
        ))}
      </div>
    </PageScaffold>
  );
}
