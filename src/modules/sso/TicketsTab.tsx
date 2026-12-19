import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { useAppClient, useActionMutation } from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { ActionButton } from "../../components/composite/ActionButton";

export function SsoTicketsTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const [lastKeyId, setLastKeyId] = useState<string | null>(null);
  const rotateTicketKey = useActionMutation({
    mutationFn: () => client.call("sso.key.rotate", {}),
    success: () => t("sso.tickets.rotateSuccess"),
    onSuccess: (res) => setLastKeyId(res.key_id),
  });

  return (
    <Card>
      <CardHeader title={t("sso.tab.tickets")} description={t("sso.tickets.desc")} />
      <CardBody className="flex flex-col gap-4">
        <p className="text-sm text-fg-secondary">{t("sso.tickets.hint")}</p>
        {lastKeyId ? (
          <p className="font-mono text-xs text-state-success">{t("sso.tickets.rotated", { id: lastKeyId })}</p>
        ) : null}
        <div>
          <ActionButton
            op="sso.key.rotate"
            variant="danger"
            icon={<RefreshCw aria-hidden className="size-3.5" />}
            question={t("sso.tickets.confirmRotate")}
            onRun={() =>
              void rotateTicketKey.run()
            }
          >
            {t("sso.tickets.rotate")}
          </ActionButton>
        </div>
      </CardBody>
    </Card>
  );
}
