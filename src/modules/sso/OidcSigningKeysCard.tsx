import { useState } from "react";
import { ChevronDown, Key, RefreshCw } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "../../components/base/DropdownMenu";
import { ActionConfirmDialog, type PendingMenuAction } from "../../components/composite/ActionConfirmDialog";
import { describeCause, useAvailability } from "../../access";

export function OidcSigningKeysCard({
  keys,
  onRotate,
}: {
  keys: readonly { id: string; alg: string; current?: boolean }[];
  onRotate: (alg: "EdDSA" | "ES256" | "RS256") => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const avail = useAvailability("sso.oidc.key.rotate");
  const reason = avail.state === "unavailable" ? describeCause(avail.cause, i18n) : avail.state === "pending" ? t("access.pending") : undefined;
  const tier = avail.state === "available" ? avail.confirm : "none";
  const [pending, setPending] = useState<PendingMenuAction | null>(null);

  const triggerRotate = (alg: "EdDSA" | "ES256" | "RS256") => {
    if (tier === "none") {
      onRotate(alg);
      return;
    }
    setPending({
      op: "sso.oidc.key.rotate",
      subject: alg,
      label: t("sso.oidc.rotateAlg", { alg }),
      question: t("sso.oidc.confirmRotate", { alg }),
      detail: t("sso.oidc.rotateHint"),
      danger: true,
      onRun: () => onRotate(alg),
    });
  };

  return (
    <>
      <Card className="surface-hero surface-chamfer-sm hairline-top">
        <CardHeader
          title={t("sso.oidc.keysTitle")}
          description={t("sso.oidc.keysDesc")}
          actions={
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="secondary" icon={<RefreshCw aria-hidden className="size-3.5" />} unavailableReason={reason}>
                  <span className="inline-flex items-center gap-1">
                    {t("sso.oidc.rotateMenu")}
                    <ChevronDown aria-hidden className="size-3.5 opacity-75" />
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-48">
                <DropdownMenuGroup>
                  <DropdownMenuLabel>{t("sso.oidc.signAlg")}</DropdownMenuLabel>
                  {(["EdDSA", "ES256", "RS256"] as const).map((alg) => (
                    <DropdownMenuItem
                      key={alg}
                      icon={<Key aria-hidden className="size-3.5" />}
                      tone="danger"
                      unavailableReason={reason}
                      onSelect={() => triggerRotate(alg)}
                    >
                      {t("sso.oidc.rotateAlg", { alg })}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        />
        <CardBody className="flex flex-col gap-3">
          {keys.length > 0 ? (
            <div className="flex flex-col divide-y divide-line-subtle">
              {keys.map((k) => (
                <div key={k.id} className="flex items-center justify-between py-2 text-xs">
                  <span className="font-mono text-fg">{k.id}</span>
                  <div className="flex items-center gap-2">
                    <Badge tone="neutral">{k.alg}</Badge>
                    {k.current ? <Badge tone="success">{t("common.current")}</Badge> : null}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-fg-tertiary">{t("sso.oidc.rotateHint")}</p>
          )}
        </CardBody>
      </Card>
      <ActionConfirmDialog action={pending} onClose={() => setPending(null)} />
    </>
  );
}
