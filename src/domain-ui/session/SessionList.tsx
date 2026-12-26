import { LogOut } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import { Badge } from "../../components/base/Badge";
import { ActionButton } from "../composite/ActionButton";
import { EntryLabel } from "../composite/EntryLabel";
import { ResourceView } from "../composite/ResourceView";
import { Time } from "../composite/Time";
import { useDomainQuery, useActionMutation, queryKeys } from "../../api";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import { useSession } from "../../session/session-context";

/**
 * 登录会话列表，带“结束会话”。account 不给是自己的（设置页“我的登录会话”），给了是那个账号的（身份页账号详情，admin）。
 * account 给了时底部另有“结束全部会话”（`identity.session.revoke_all`，管理员，确认档由后端给，当前为按住确认）。
 * 结束当前会话时确认问题写明会立刻退出登录；之后的第一个请求得到 401，走统一的登出跳转。
 */
export function SessionList({ account, label }: { account?: string; label: string }) {
  const { t } = useI18n();
  const source = useSession();
  const now = useNow();
  const sessionKey = queryKeys.hub.session.list(account ?? "self");
  const revokeAllSessions = useActionMutation({
    mutationFn: () => source.revokeAll(account ?? ""),
    success: () => t("session.revokedAll", { account: account ?? "" }),
    invalidate: [sessionKey],
  });
  const revokeSession = useActionMutation({
    mutationFn: (id: string) => source.revoke(id),
    success: () => t("session.revoked"),
    invalidate: [sessionKey],
  });
  const sessions = useDomainQuery(sessionKey, (signal) => source.sessions(account, signal));
  const time = (ts: number) => <Time ts={unixSeconds(ts)} now={now} className="font-mono" />;
  const revokeAll =
    account && sessions.data && sessions.data.length > 0 ? (
      <div className="flex justify-end">
        <ActionButton op="identity.session.revoke_all" resource={account} variant="danger" icon={<LogOut aria-hidden className="size-3.5" />} onRun={() => void revokeAllSessions.run()}>
          {t("session.revokeAll")}
        </ActionButton>
      </div>
    ) : null;
  return (
    <div className="flex flex-col gap-3">
    <ResourceView resource={sessions}>
      {(rows) =>
        rows.length === 0 ? (
          <p className="text-sm text-fg-tertiary">{t("session.empty")}</p>
        ) : (
          <ul aria-label={label} className="flex flex-col divide-y divide-line-subtle rounded-lg border border-line-subtle bg-surface">
            {rows.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center gap-2 text-sm text-fg">
                    <EntryLabel via={s.via} />
                    {s.current ? (
                      <Badge tone="accent" dot>
                        {t("session.current")}
                      </Badge>
                    ) : null}
                  </span>
                  <span className="flex flex-wrap gap-x-3 text-xs text-fg-tertiary">
                    <span>
                      {t("session.created")} {time(s.createdAt)}
                    </span>
                    <span>
                      {t("session.lastSeen")} {time(s.lastSeenAt)}
                    </span>
                    <span>
                      {t("session.expires")} {time(s.expiresAt)}
                    </span>
                  </span>
                </div>
                <ActionButton
                  op="identity.session.revoke"
                  icon={<LogOut aria-hidden className="size-3.5" />}
                  question={s.current ? t("session.revokeCurrentQuestion") : account ? t("session.revokeQuestion", { account }) : t("session.revokeOwnQuestion")}
                  onRun={() => void revokeSession.run(s.id)}
                >
                  {t("session.revoke")}
                </ActionButton>
              </li>
            ))}
          </ul>
        )
      }
    </ResourceView>
    {revokeAll}
    </div>
  );
}
