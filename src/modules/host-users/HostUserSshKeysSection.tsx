import { useState } from "react";
import { KeyRound, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { DetailSection } from "../../components/composite/DetailSection";
import { Fields } from "../../components/composite/Fields";
import { FingerprintText } from "../../components/composite/FingerprintText";
import { ResourceView } from "../../components/composite/ResourceView";
import { TableSkeleton } from "../../primitive/loading";
import { queryKeys, useActionMutation, useHostQuery } from "../../api";
import { useNodeScope } from "../../node-scope";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import { sshKeyStatusMeta } from "./model";
import type { HostSSHKey, HostSSHKeyGenerated } from "./ssh-keys-source";

/** 单用户上下文下的 SSH 公钥生命周期管理；仅按路由参数 user 工作，不依赖 host_user.list。 */
export function HostUserSshKeysSection({
  user,
  canKeys,
  keysDeny,
}: {
  user: string;
  canKeys?: boolean;
  keysDeny?: string;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useSources().sshKeys;
  const { nodeId } = useNodeScope();
  const keysQuery = useHostQuery((n) => queryKeys.host.users.keys(n, user), (signal) => source.list(user, signal));
  const addAvail = useAvailability("sshkey.add", user);
  const genAvail = useAvailability("sshkey.generate", user);

  const [addOpen, setAddOpen] = useState(false);
  const [addName, setAddName] = useState("");
  const [addPubKey, setAddPubKey] = useState("");

  const [genOpen, setGenOpen] = useState(false);
  const [genName, setGenName] = useState("");
  const [generated, setGenerated] = useState<HostSSHKeyGenerated | null>(null);

  const [rotateTarget, setRotateTarget] = useState<HostSSHKey | null>(null);
  const [rotatePubKey, setRotatePubKey] = useState("");

  const invalidate = [queryKeys.host.users.keys(nodeId, user), queryKeys.host.users.detail(nodeId, user)];

  const addKey = useActionMutation({
    mutationFn: (vars: { name: string; publicKey: string }) => source.add({ host_user: user, name: vars.name, public_key: vars.publicKey }),
    success: () => t("hostUsers.keys.added"),
    invalidate,
    onSuccess: () => {
      setAddOpen(false);
      setAddName("");
      setAddPubKey("");
    },
  });

  const generateKey = useActionMutation({
    mutationFn: (vars: { name: string }) => source.generate({ host_user: user, name: vars.name }),
    success: () => t("hostUsers.keys.generated"),
    invalidate,
    onSuccess: (res) => {
      setGenOpen(false);
      setGenName("");
      setGenerated(res);
    },
  });

  const enableKey = useActionMutation({
    mutationFn: (fingerprint: string) => source.enable({ host_user: user, fingerprint }),
    success: () => t("hostUsers.keys.enabled"),
    invalidate,
  });

  const disableKey = useActionMutation({
    mutationFn: (fingerprint: string) => source.disable({ host_user: user, fingerprint }),
    success: () => t("hostUsers.keys.disabled"),
    invalidate,
  });

  const rotateKey = useActionMutation({
    mutationFn: (vars: { oldFingerprint: string; publicKey: string }) =>
      source.rotate({ host_user: user, old_fingerprint: vars.oldFingerprint, public_key: vars.publicKey }),
    success: () => t("hostUsers.keys.rotated"),
    invalidate,
    onSuccess: () => {
      setRotateTarget(null);
      setRotatePubKey("");
    },
  });

  const revokeKey = useActionMutation({
    mutationFn: (fingerprint: string) => source.revoke({ host_user: user, fingerprint }),
    success: () => t("hostUsers.keys.revoked"),
    invalidate,
  });

  const pruneKeys = useActionMutation({
    mutationFn: () => source.prune(user),
    success: () => t("hostUsers.keys.pruned"),
    invalidate,
  });

  const keyBlocked = canKeys === false ? keysDeny || t("hostUsers.keys.cannotManage") : undefined;

  return (
    <DetailSection
      title={t("hostUsers.keys.title")}
      icon={<KeyRound aria-hidden />}
      aside={
        <div className="flex flex-wrap items-center gap-1.5">
          <Button variant="ghost" size="sm" icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={() => void keysQuery.reload()}>
            {t("common.refresh")}
          </Button>
          <ActionButton
            op="sshkey.prune"
            resource={user}
            variant="ghost"
            size="sm"
            icon={<Trash2 aria-hidden className="size-3.5" />}
            blocked={keyBlocked}
            onRun={() => void pruneKeys.run()}
          >
            {t("hostUsers.keys.prune")}
          </ActionButton>
          <Button
            variant="secondary"
            size="sm"
            icon={<Sparkles aria-hidden className="size-3.5" />}
            unavailableReason={
              keyBlocked ?? (genAvail.state === "unavailable" ? describeCause(genAvail.cause, i18n) : genAvail.state === "pending" ? t("access.pending") : undefined)
            }
            onClick={() => setGenOpen(true)}
          >
            {t("hostUsers.keys.generate")}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus aria-hidden className="size-3.5" />}
            unavailableReason={
              keyBlocked ?? (addAvail.state === "unavailable" ? describeCause(addAvail.cause, i18n) : addAvail.state === "pending" ? t("access.pending") : undefined)
            }
            onClick={() => setAddOpen(true)}
          >
            {t("hostUsers.keys.add")}
          </Button>
        </div>
      }
    >
      {keyBlocked ? <p className="mb-3 text-xs text-fg-tertiary">{keyBlocked}</p> : null}

      <ResourceView resource={keysQuery} skeleton={<TableSkeleton rows={3} />}>
        {(keys) =>
          keys.length === 0 ? (
            <p className="py-6 text-center text-sm text-fg-tertiary">{t("hostUsers.keys.empty")}</p>
          ) : (
            <div className="divide-y divide-line-subtle">
            {keys.map((k) => {
              const statusMeta = sshKeyStatusMeta(k.status);
              const isDisabled = k.status.trim().toLowerCase() === "disabled";
              const isRevoked = k.status.trim().toLowerCase() === "revoked";
              return (
                <div key={k.fingerprint} className="flex flex-col gap-2.5 py-3 first:pt-0 last:pb-0 narrow:flex-row narrow:items-center narrow:justify-between">
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-fg">{k.name || k.comment || t("hostUsers.keys.unnamed")}</span>
                      <Badge tone={statusMeta.tone}>{statusMeta.key ? t(statusMeta.key) : k.status}</Badge>
                      {k.type ? <Badge mono tone="neutral">{k.type}</Badge> : null}
                      {!k.managed ? <Badge tone="neutral">{t("hostUsers.keys.unmanaged")}</Badge> : null}
                    </div>
                    <FingerprintText value={k.fingerprint} />
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {k.managed && !isRevoked ? (
                      isDisabled ? (
                        <ActionButton op="sshkey.enable" resource={user} size="sm" variant="secondary" onRun={() => void enableKey.run(k.fingerprint)}>
                          {t("hostUsers.enable")}
                        </ActionButton>
                      ) : (
                        <ActionButton op="sshkey.disable" resource={user} size="sm" variant="secondary" onRun={() => void disableKey.run(k.fingerprint)}>
                          {t("hostUsers.disable")}
                        </ActionButton>
                      )
                    ) : null}
                    {k.managed && !isRevoked ? (
                      <Button variant="ghost" size="sm" onClick={() => { setRotateTarget(k); setRotatePubKey(""); }}>
                        {t("hostUsers.keys.rotate")}
                      </Button>
                    ) : null}
                    {!isRevoked ? (
                      <ActionButton
                        op="sshkey.revoke"
                        resource={user}
                        subject={k.name || k.fingerprint}
                        size="sm"
                        variant="danger"
                        onRun={() => void revokeKey.run(k.fingerprint)}
                      >
                        {t("hostUsers.keys.revoke")}
                      </ActionButton>
                    ) : null}
                  </div>
                </div>
              );
            })}
            </div>
          )
        }
      </ResourceView>

      {/* Add public key dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent
          title={t("hostUsers.keys.add")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setAddOpen(false)}>
                {t("common.cancel")}
              </Button>
              <ActionButton
                op="sshkey.add"
                resource={user}
                variant="primary"
                blocked={addPubKey.trim() ? undefined : t("hostUsers.keys.needKey")}
                onRun={() => void addKey.run({ name: addName.trim(), publicKey: addPubKey.trim() })}
              >
                {t("hostUsers.keys.add")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <TextField label={t("hostUsers.keys.col.name")} value={addName} onChange={(e) => setAddName(e.target.value)} />
            <TextField label={t("hostUsers.keys.publicKey")} mono value={addPubKey} onChange={(e) => setAddPubKey(e.target.value)} />
          </div>
        </DialogContent>
      </Dialog>

      {/* Generate keypair dialog */}
      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent
          title={t("hostUsers.keys.generate")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setGenOpen(false)}>
                {t("common.cancel")}
              </Button>
              <ActionButton
                op="sshkey.generate"
                resource={user}
                variant="primary"
                blocked={genName.trim() ? undefined : t("hostUsers.keys.needName")}
                onRun={() => void generateKey.run({ name: genName.trim() })}
              >
                {t("hostUsers.keys.generate")}
              </ActionButton>
            </>
          }
        >
          <TextField label={t("hostUsers.keys.col.name")} value={genName} onChange={(e) => setGenName(e.target.value)} />
        </DialogContent>
      </Dialog>

      {/* Generated keypair result dialog */}
      <Dialog open={generated !== null} onOpenChange={(open) => { if (!open) setGenerated(null); }}>
        <DialogContent
          title={t("hostUsers.keys.generatedTitle")}
          footer={
            <Button variant="primary" onClick={() => setGenerated(null)}>
              {t("common.close")}
            </Button>
          }
        >
          {generated ? (
            <Fields
              items={[
                [t("hostUsers.keys.col.fingerprint"), <FingerprintText value={generated.fingerprint} />],
                [t("hostUsers.keys.privateKeyPath"), generated.private_key_path, { mono: true }],
                [t("hostUsers.keys.publicKey"), generated.public_key, { mono: true }],
              ]}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Rotate key dialog */}
      <Dialog open={rotateTarget !== null} onOpenChange={(open) => { if (!open) setRotateTarget(null); }}>
        <DialogContent
          title={t("hostUsers.keys.rotate")}
          footer={
            <>
              <Button variant="ghost" onClick={() => setRotateTarget(null)}>
                {t("common.cancel")}
              </Button>
              <ActionButton
                op="sshkey.rotate"
                resource={user}
                variant="primary"
                blocked={rotatePubKey.trim() ? undefined : t("hostUsers.keys.needKey")}
                onRun={() => {
                  if (rotateTarget) void rotateKey.run({ oldFingerprint: rotateTarget.fingerprint, publicKey: rotatePubKey.trim() });
                }}
              >
                {t("hostUsers.keys.rotate")}
              </ActionButton>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            {rotateTarget ? <FingerprintText value={rotateTarget.fingerprint} /> : null}
            <TextField label={t("hostUsers.keys.newPublicKey")} mono value={rotatePubKey} onChange={(e) => setRotatePubKey(e.target.value)} />
          </div>
        </DialogContent>
      </Dialog>
    </DetailSection>
  );
}
