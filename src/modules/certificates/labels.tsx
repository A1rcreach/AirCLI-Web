import { Badge, type BadgeTone } from "../../components/base/Badge";
import { useI18n } from "../../i18n/i18n-context";
import { daysUntil } from "../../i18n/format";
import { expiryTier, type ExpiryTier } from "./model";
import { unixSeconds } from "../../primitive/time";

const TIER_TONE: Record<ExpiryTier, BadgeTone> = { expired: "danger", d7: "danger", d14: "warning", d30: "info", ok: "success" };

/** 到期徽标：颜色 + 文字（“剩 5 天”“已过期”“有效”） */
export function ExpiryBadge({ notAfter, now }: { notAfter: number; now: number }) {
  const { t } = useI18n();
  const tier = expiryTier(notAfter, now);
  const days = daysUntil(unixSeconds(notAfter), unixSeconds(now));
  const text = tier === "expired" ? t("cert.expired") : tier === "ok" ? t("cert.valid") : t("cert.daysLeft", { n: days });
  return (
    <Badge tone={TIER_TONE[tier]} dot>
      {text}
    </Badge>
  );
}
