import { useCallback, useState } from "react";
import { Ban, Trash2 } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { formatDateTime, formatRelative } from "../../i18n/format";
import { InspectorContent } from "../../layout/InspectorContent";
import { Fields } from "../../components/composite/Fields";
import { ResourceView } from "../../components/composite/ResourceView";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useListDetail } from "../../components/composite/list-detail";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { TextField } from "../../components/base/TextField";
import { REASON_ISSUE_KEY, revokeReasonIssue } from "../certificates/model";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { AppLink, useNavigation } from "../../routing";
import { useIdentitySource } from "./identity-source-context";
import type { TokenKind } from "./model";
import { RemoteState } from "./TokensView";
import type { OidcClient, OidcKey, RemoteCert } from "./source";

/** /identity/tokens/$kind/$id：三类凭据的详情（没有单条 show op，取列表里的那一条）。删除客户端、吊销远程证书是高危写。 */
export function TokenDetail({ kind, id }: { kind: TokenKind; id: string }) {
  const { t } = useI18n();
  const source = useIdentitySource();
  const list = useListDetail(id);
  const { navigate } = useNavigation();
  const close = useCallback(() => void navigate({ to: "/identity/tokens", search: kind === "client" ? {} : { kind } }), [navigate, kind]);
  const item = useResource(async (signal): Promise<OidcClient | OidcKey | RemoteCert | undefined> => {
    if (kind === "client") return (await source.clients(signal)).find((c) => c.id === id);
    if (kind === "key") return (await source.keys(signal)).find((k) => k.id === id);
    return latestRemote(await source.remoteCerts(signal), id);
  }, [source, kind, id]);
  const after = (ok: boolean, gone: boolean) => {
    if (!ok) return;
    list.reload();
    if (gone) close();
    else item.reload();
  };
  return (
    <InspectorContent title={id} onClose={close}>
      <ResourceView resource={item}>
        {(x) =>
          !x ? (
            <p className="text-sm text-fg-tertiary">{t("identity.tokenGone", { id })}</p>
          ) : kind === "client" ? (
            <ClientBody c={x as OidcClient} onDone={(ok) => after(ok, true)} />
          ) : kind === "key" ? (
            <KeyBody k={x as OidcKey} />
          ) : (
            <RemoteBody c={x as RemoteCert} onDone={(ok) => after(ok, false)} />
          )
        }
      </ResourceView>
    </InspectorContent>
  );
}

function ClientBody({ c, onDone }: { c: OidcClient; onDone: (ok: boolean) => void }) {
  const { t, locale } = useI18n();
  const source = useIdentitySource();
  const run = useRunAction();
  return (
    <>
      <header className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-base text-fg">{c.id}</span>
        <Badge tone={c.public ? "info" : "neutral"}>{t(c.public ? "identity.client.public" : "identity.client.confidential")}</Badge>
      </header>
      <Fields
        items={[
          [t("identity.client.alg"), c.signAlg, { mono: true }],
          [t("identity.client.account"), c.account ? <AppLink key="a" to="/identity/accounts/$user" params={{ user: c.account }} className="font-mono hover:underline">{c.account}</AppLink> : t("identity.client.noAccount")],
          [t("identity.client.redirects"), c.redirectUris.length ? <ul key="r" className="flex flex-col gap-0.5 font-mono text-xs">{c.redirectUris.map((u) => <li key={u} className="break-all">{u}</li>)}</ul> : "—"],
          [t("identity.col.created"), (c.createdBy ? c.createdBy + " · " : "") + formatDateTime(locale, c.createdAt)],
          ...(c.note ? [[t("identity.create.note"), c.note] as const] : []),
        ]}
      />
      <p className="text-xs text-fg-tertiary">{t(c.public ? "identity.client.publicHint" : "identity.client.secretHint")}</p>
      <div className="border-t border-line-subtle pt-4">
        <ActionButton op="identity.oidc.client.delete" variant="danger" icon={<Trash2 aria-hidden className="size-3.5" />} question={t("identity.client.deleteQuestion", { id: c.id })} onRun={() => void run(() => source.deleteClient(c.id), t("identity.client.deleted", { id: c.id })).then(onDone)}>
          {t("identity.client.delete")}
        </ActionButton>
      </div>
    </>
  );
}

function KeyBody({ k }: { k: OidcKey }) {
  const { t, locale } = useI18n();
  const now = useNow();
  return (
    <>
      <header className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-sm text-fg">{k.alg}</span>
        {k.current ? <Badge tone="success" dot>{t("identity.key.current")}</Badge> : <Badge tone="warning">{t("identity.key.retiring", { when: formatRelative(locale, k.retireAt, now) })}</Badge>}
      </header>
      <Fields
        items={[
          [t("identity.key.id"), k.id, { mono: true }],
          [t("identity.col.created"), formatDateTime(locale, k.createdAt), { mono: true }],
          ...(k.current ? [] : [[t("identity.key.retireAt"), formatDateTime(locale, k.retireAt), { mono: true }] as const]),
        ]}
      />
      <p className="text-xs text-fg-tertiary">{t("identity.key.hint")}</p>
    </>
  );
}

/** 一个名字可能有多代证书（列表按签发先后）：取当前那张，都吊销了取最新一张 */
function latestRemote(certs: readonly RemoteCert[], name: string): RemoteCert | undefined {
  const mine = certs.filter((c) => c.name === name);
  return [...mine].reverse().find((c) => !c.revokedAt) ?? mine.at(-1);
}

function RemoteBody({ c, onDone }: { c: RemoteCert; onDone: (ok: boolean) => void }) {
  const { t, locale } = useI18n();
  const source = useIdentitySource();
  const run = useRunAction();
  const now = useNow();
  const [reason, setReason] = useState("");
  const issue = revokeReasonIssue(reason);
  return (
    <>
      <header className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-base text-fg">{c.name}</span>
        <RemoteState cert={c} now={now} />
      </header>
      <Fields
        items={[
          [t("identity.remote.generation"), String(c.generation), { mono: true }],
          [t("identity.remote.serial"), c.serial, { mono: true }],
          [t("cert.fingerprint"), c.fingerprint.replace(/(..)(?=.)/g, "$1:"), { mono: true }],
          [t("cert.col.notAfter"), formatDateTime(locale, c.notAfter) + " · " + formatRelative(locale, c.notAfter, now), { mono: true }],
          ...(c.revokedAt ? [[t("identity.remote.revokedAt"), formatDateTime(locale, c.revokedAt), { mono: true }] as const] : []),
        ]}
      />
      <section className="flex flex-col gap-2">
        <p className="type-overline">{t("cert.pem")}</p>
        <pre className="max-h-48 overflow-auto rounded-md bg-inset p-3 font-mono text-[11px] leading-4 text-fg-secondary">{c.certificate}</pre>
      </section>
      {c.revokedAt ? null : (
        <div className="flex flex-col gap-3 border-t border-line-subtle pt-4">
          <TextField label={t("cert.revoke.reason")} value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} description={t("cert.revoke.reasonHint")} />
          <div>
            {issue ? (
              <Button variant="danger" icon={<Ban aria-hidden className="size-3.5" />} unavailableReason={t(REASON_ISSUE_KEY[issue])}>
                {t("identity.remote.revoke")}
              </Button>
            ) : (
              <ActionButton op="cert.remote.revoke" variant="danger" icon={<Ban aria-hidden className="size-3.5" />} question={t("identity.remote.revokeQuestion", { name: c.name })} onRun={() => void run(() => source.revokeRemote(c.name, reason.trim()), t("identity.remote.revokedDone", { name: c.name })).then(onDone)}>
                {t("identity.remote.revoke")}
              </ActionButton>
            )}
          </div>
        </div>
      )}
    </>
  );
}
