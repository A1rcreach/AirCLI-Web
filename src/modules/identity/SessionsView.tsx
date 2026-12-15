import { RefreshCw, LogOut } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { ActionButton } from "../../components/composite/ActionButton";
import { CommitTextField } from "../../components/composite/CommitTextField";
import { DataTable, type Column } from "../../components/composite/DataTable";
import { EntryLabel } from "../../components/composite/EntryLabel";
import { ResourceView } from "../../components/composite/ResourceView";
import { Time } from "../../components/composite/Time";
import { useRunAction } from "../../components/composite/run-action";
import { useResource } from "../../primitive/async";
import { useNow } from "../../primitive/time";
import { useNavigation } from "../../routing";
import { IdentityScaffold } from "./IdentityScaffold";
import { useIdentitySource } from "./identity-source-context";
import type { SessionSearch } from "./model";
import type { Session } from "./source";

/**
 * /identity/sessions：登录会话（identity.session.list / revoke）。默认是自己的会话，
 * ?user= 看别人的（admin）；结束一个会话后它的令牌从下一个请求起被拒，结束的若是当前会话，这个页面的下一次请求就会回到登录。
 */
export function SessionsView({ search }: { search: SessionSearch }) {
  const { t } = useI18n();
  const source = useIdentitySource();
  const now = useNow();
  const run = useRunAction();
  const { navigate } = useNavigation();
  const sessions = useResource((signal) => source.sessions(search.user, signal), [source, search.user]);

  const columns: Column<Session>[] = [
    { key: "user", header: t("identity.session.user"), cell: (s) => <span className="font-medium text-fg">{s.user}</span> },
    { key: "via", header: t("audit.col.entry"), cell: (s) => <EntryLabel via={s.via} /> },
    { key: "created", header: t("identity.session.created"), cell: (s) => <Time ts={s.createdAt} now={now} className="whitespace-nowrap font-mono text-xs text-fg-secondary" /> },
    { key: "seen", header: t("identity.session.lastSeen"), cell: (s) => <Time ts={s.lastSeenAt} now={now} className="whitespace-nowrap font-mono text-xs text-fg-secondary" /> },
    { key: "expires", header: t("identity.session.expires"), cell: (s) => <Time ts={s.expiresAt} now={now} className="whitespace-nowrap font-mono text-xs text-fg-tertiary" /> },
    { key: "current", header: t("identity.col.state"), cell: (s) => (s.current ? <Badge tone="accent" dot>{t("identity.session.current")}</Badge> : <span className="text-fg-tertiary">—</span>) },
    {
      key: "revoke",
      header: <span className="sr-only">{t("identity.session.revoke")}</span>,
      className: "w-px",
      cell: (s) => (
        <ActionButton
          op="identity.session.revoke"
          icon={<LogOut aria-hidden className="size-3.5" />}
          question={t(s.current ? "identity.session.revokeCurrentQuestion" : "identity.session.revokeQuestion", { user: s.user })}
          onRun={() => void run(() => source.revokeSession(s.id), t("identity.session.revoked")).then((ok) => ok && sessions.reload())}
        >
          {t("identity.session.revoke")}
        </ActionButton>
      ),
    },
  ];

  return (
    <IdentityScaffold
      section="sessions"
      actions={
        <Button icon={<RefreshCw aria-hidden className="size-3.5" />} onClick={sessions.reload}>
          {t("common.refresh")}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <div className="max-w-sm">
          <CommitTextField
            label={t("identity.session.user")}
            value={search.user ?? ""}
            onCommit={(v) => void navigate({ to: "/identity/sessions", search: v ? { user: v } : {}, replace: true })}
            placeholder={t("identity.session.userPlaceholder")}
            description={t("identity.session.userHint")}
          />
        </div>
        <ResourceView resource={sessions}>
          {(rows) => <DataTable label={t("identity.sessions")} columns={columns} rows={rows} rowKey={(s) => s.id} empty={t("identity.session.empty")} />}
        </ResourceView>
      </div>
    </IdentityScaffold>
  );
}
