import { PackageCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { AppLink } from "../../routing";

/** 说明怎么升级网关：替换程序文件就行，没有按钮（交接过程见后端 COD-37 G-3）。 */
export function UpgradeNote() {
  const { t } = useI18n();
  const title = t("sites.upgrade.title");
  return (
    <section aria-label={title} className="flex flex-col gap-2 rounded-lg border border-line-subtle bg-surface p-4">
      <h2 className="flex items-center gap-2 text-sm font-medium text-fg-secondary">
        <PackageCheck aria-hidden className="size-4 text-accent-fg" />
        {title}
      </h2>
      <p className="text-sm text-fg">{t("sites.upgrade.how")}</p>
      <ul className="list-disc pl-5 text-sm text-fg-secondary marker:text-fg-tertiary">
        <li>{t("sites.upgrade.handover")}</li>
        <li>{t("sites.upgrade.failure")}</li>
        <li>
          {t("sites.upgrade.inbox")}{" "}
          <AppLink to="/notifications" className="text-accent-fg hover:underline">
            {t("sites.upgrade.inboxLink")}
          </AppLink>
        </li>
      </ul>
    </section>
  );
}
