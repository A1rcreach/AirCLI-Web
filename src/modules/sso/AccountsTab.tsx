import { useState } from "react";
import { useFormDraft } from "../../runtime/form";
import { Plus, Trash2, Users } from "lucide-react";
import {
  useAppClient,
  queryKeys,
  useActionMutation,
  useDomainQuery,
} from "../../api";
import { useI18n } from "../../i18n/i18n-context";
import { TableSkeleton } from "../../components/base/Skeleton";
import { Badge } from "../../components/base/Badge";
import { Button } from "../../components/base/Button";
import { Card, CardBody, CardHeader } from "../../components/base/Card";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../domain-ui/composite/ActionButton";
import { EmptyState } from "../../components/composite/EmptyState";
import { ErrorCallout } from "../../domain-ui/composite/ErrorCallout";
import { Time } from "../../domain-ui/composite/Time";
import { unixSeconds } from "../../primitive/time";
import { useNow } from "../../runtime/time";
import type { SSOAccountInfo } from "../../contract/contract";

interface CreateAccountDraft {
  username: string;
  displayName: string;
  email: string;
  password: string;
  groupsText: string;
}

interface EditGroupsDraft {
  groupsText: string;
}

const EMPTY_CREATE_ACCOUNT: CreateAccountDraft = {
  username: "",
  displayName: "",
  email: "",
  password: "",
  groupsText: "",
};
const EMPTY_EDIT_GROUPS: EditGroupsDraft = { groupsText: "" };

export function SsoAccountsTab() {
  const { t } = useI18n();
  const client = useAppClient();
  const now = useNow();

  const {
    data: accounts = [],
    isLoading,
    error,
    refetch,
  } = useDomainQuery(queryKeys.hub.sso.accounts, (signal) =>
    client.call("sso.account.list", undefined, { signal }),
  );

  const [createOpen, setCreateOpen] = useState(false);
  // 创建账号表单草稿（字段级校验与提交阻断条件保持原样）
  const createForm = useFormDraft(EMPTY_CREATE_ACCOUNT);
  const { username, displayName, email, password, groupsText } =
    createForm.draft;

  const [editUser, setEditUser] = useState<SSOAccountInfo | null>(null);
  // 编辑分组表单草稿：initial 为打开时该账号的分组文本，dirty 表示分组是否被改动
  const editForm = useFormDraft(EMPTY_EDIT_GROUPS);
  const editGroups = editForm.draft.groupsText;

  const createAccount = useActionMutation({
    mutationFn: (groups: string[]) =>
      client.call("sso.account.create", {
        username: username.trim(),
        password,
        ...(displayName.trim() ? { display_name: displayName.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(groups.length ? { groups } : {}),
      }),
    success: () => t("sso.account.created"),
    invalidate: [queryKeys.hub.sso.accounts],
    onSuccess: () => {
      setCreateOpen(false);
      createForm.reset(EMPTY_CREATE_ACCOUNT);
    },
  });
  const saveGroups = useActionMutation({
    mutationFn: (groups: string[]) =>
      client.call("sso.account.groups.set", {
        username: editUser?.username ?? "",
        groups,
      }),
    success: () => t("sso.account.groupsSaved"),
    invalidate: [queryKeys.hub.sso.accounts],
    onSuccess: () => setEditUser(null),
  });
  const deleteAccount = useActionMutation({
    mutationFn: (name: string) => client.call("sso.account.delete", { name }),
    success: () => t("sso.account.deleted"),
    invalidate: [queryKeys.hub.sso.accounts],
  });

  const handleCreate = async () => {
    const groups = groupsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await createAccount.run(groups);
  };

  const handleSaveGroups = async () => {
    if (!editUser) return;
    const groups = editGroups
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    await saveGroups.run(groups);
  };

  return (
    <Card>
      <CardHeader
        title={t("sso.tab.accounts")}
        description={t("sso.account.desc")}
        actions={
          <Button
            variant="primary"
            size="sm"
            icon={<Plus aria-hidden className="size-3.5" />}
            onClick={() => setCreateOpen(true)}
          >
            {t("sso.account.create")}
          </Button>
        }
      />
      <CardBody>
        {error ? (
          <ErrorCallout error={error} onRetry={() => void refetch()} />
        ) : isLoading ? (
          <TableSkeleton rows={5} columns={4} label={t("state.loading")} />
        ) : accounts.length === 0 ? (
          <EmptyState
            icon={<Users aria-hidden className="size-5" />}
            title={t("sso.account.empty")}
            description={t("sso.account.emptyDesc")}
          />
        ) : (
          <div className="flex flex-col divide-y divide-line-subtle">
            {accounts.map((acc) => (
              <div
                key={acc.username}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-medium text-fg">
                      {acc.username}
                    </span>
                    {acc.display_name ? (
                      <span className="text-xs text-fg-secondary">
                        ({acc.display_name})
                      </span>
                    ) : null}
                    {acc.disabled ? (
                      <Badge tone="danger">{t("sso.account.disabled")}</Badge>
                    ) : null}
                    {acc.groups.map((g) => (
                      <Badge key={g} tone="neutral">
                        {g}
                      </Badge>
                    ))}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-3 text-2xs text-fg-tertiary">
                    {acc.email ? <span>{acc.email}</span> : null}
                    <span>
                      {t("common.createdAt")}{" "}
                      <Time ts={unixSeconds(acc.created_at)} now={now} />
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setEditUser(acc);
                      editForm.reset({ groupsText: acc.groups.join(", ") });
                    }}
                  >
                    {t("sso.account.editGroups")}
                  </Button>
                  <ActionButton
                    op="sso.account.delete"
                    variant="ghost"
                    size="sm"
                    className="text-fg-tertiary hover:bg-state-danger-soft hover:text-state-danger"
                    icon={<Trash2 aria-hidden className="size-3.5" />}
                    question={t("sso.account.confirmDelete", {
                      name: acc.username,
                    })}
                    onRun={() => void deleteAccount.run(acc.username)}
                  >
                    {t("action.delete")}
                  </ActionButton>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardBody>

      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          // 取消、ESC、点遮罩或关闭按钮都清空草稿，明文密码不留在内存里等下次打开
          if (!open) createForm.reset(EMPTY_CREATE_ACCOUNT);
        }}
      >
        <DialogContent
          title={t("sso.account.create")}
          description={t("sso.account.createHint")}
        >
          <div className="flex flex-col gap-3">
            <TextField
              label={t("sso.field.username")}
              value={username}
              onChange={(e) => createForm.setField("username", e.target.value)}
            />
            <TextField
              label={t("sso.field.displayName")}
              value={displayName}
              onChange={(e) =>
                createForm.setField("displayName", e.target.value)
              }
            />
            <TextField
              label={t("sso.field.email")}
              value={email}
              onChange={(e) => createForm.setField("email", e.target.value)}
            />
            <TextField
              label={t("sso.field.password")}
              type="password"
              value={password}
              onChange={(e) => createForm.setField("password", e.target.value)}
            />
            <TextField
              label={t("sso.field.groups")}
              value={groupsText}
              onChange={(e) =>
                createForm.setField("groupsText", e.target.value)
              }
              placeholder="ops, devs"
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setCreateOpen(false);
                  createForm.reset(EMPTY_CREATE_ACCOUNT);
                }}
              >
                {t("action.cancel")}
              </Button>
              <ActionButton
                op="sso.account.create"
                variant="primary"
                blocked={
                  !username.trim() || password.length < 12
                    ? t("sso.account.createHint")
                    : undefined
                }
                onRun={() => void handleCreate()}
              >
                {t("action.create")}
              </ActionButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(editUser)}
        onOpenChange={(o) => !o && setEditUser(null)}
      >
        <DialogContent
          title={t("sso.account.editGroups")}
          description={editUser?.username ?? ""}
        >
          <div className="flex flex-col gap-3">
            <TextField
              label={t("sso.field.groups")}
              value={editGroups}
              onChange={(e) => editForm.setField("groupsText", e.target.value)}
              placeholder="ops, devs"
            />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditUser(null)}>
                {t("action.cancel")}
              </Button>
              <ActionButton
                op="sso.account.groups.set"
                variant="primary"
                onRun={() => void handleSaveGroups()}
              >
                {t("action.save")}
              </ActionButton>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
