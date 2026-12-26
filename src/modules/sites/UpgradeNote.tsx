import { PackageCheck } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { AppLink } from "../../navigation";
import { Disclosure } from "../../components/base/Disclosure";

/** 说明怎么升级网关：替换程序文件就行，没有按钮（交接过程见后端 COD-37 G-3）。低频说明，默认收起成一行。 */
export function UpgradeNote() {
  const { t } = useI18n();
  const title = t("sites.upgrade.title");
  return (
    <section aria-label={title}>
      <Disclosure framed summary={title} hint={t("sites.upgrade.hint")} icon={<PackageCheck aria-hidden className="size-4" />}>
        <p className="text-sm text-fg">{t("sites.upgrade.how")}</p>
        <ul className="mt-2 list-disc pl-5 text-sm text-fg-secondary marker:text-fg-tertiary">
          <li>{t("sites.upgrade.handover")}</li>
          <li>{t("sites.upgrade.failure")}</li>
          <li>
            {t("sites.upgrade.inbox")}{" "}
            <AppLink to="/notifications" className="text-accent-fg hover:underline">
              {t("sites.upgrade.inboxLink")}
            </AppLink>
          </li>
        </ul>
      </Disclosure>
    </section>
  );
}
