import { useI18n } from "../i18n/i18n-context";
import { Badge } from "../components/base/Badge";
import { Card, CardBody, CardHeader } from "../components/base/Card";
import { Skeleton } from "../components/base/Skeleton";
import { PageScaffold } from "../layout/PageScaffold";
import type { ModuleManifest, PlannedSection } from "./module-manifest";

/** 路由占位：展示该页规划中的信息结构、在等哪个后端批次与骨架屏。业务实现时整页替换。 */
export function PlannedPage({ module }: { module: ModuleManifest }) {
  const { t } = useI18n();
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
      <PlannedBody sections={module.sections ?? []} waitsFor={module.waitsFor} />
    </PageScaffold>
  );
}

/** 占位的正文：已实现模块里还没有后端的那一块（如身份 › 会话）也用它，所以单独导出。 */
export function PlannedBody({ sections, waitsFor }: { sections: readonly PlannedSection[]; waitsFor?: string }) {
  const { t, locale } = useI18n();
  return (
    <>
      <p className="mb-5 text-sm text-fg-tertiary">{waitsFor ? t("page.planned.waits", { batch: waitsFor }) : t("page.planned.unscheduled")}</p>
      <div className="grid grid-cols-1 gap-4 compact:grid-cols-2 wide:grid-cols-3">
        {sections.map((section) => (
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
    </>
  );
}
