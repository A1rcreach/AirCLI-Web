import type { Dispatch, SetStateAction } from "react";
import type { NotifyChannelInfo, NotifyRouteInfo } from "../../contract/contract";
import { useI18n } from "../../i18n/i18n-context";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Switch } from "../../components/base/Switch";
import { MatcherEditor } from "../../components/composite/MatcherEditor";
import { ChannelChipPicker, FormDialogFooter } from "./FormPrimitives";
import {
  MAX_GROUP_WAIT_SEC,
  MAX_REPEAT_OR_ESCALATE_SEC,
  checkRouteDraft,
  type RouteDraft,
} from "./route-draft";

const toggleId = (list: readonly string[], id: string): readonly string[] =>
  list.includes(id) ? list.filter((x) => x !== id) : [...list, id];

export type RouteEditing = { mode: "create" } | { mode: "edit"; info: NotifyRouteInfo };

interface RouteFormDialogProps {
  editing: RouteEditing | null;
  draft: RouteDraft;
  setDraft: Dispatch<SetStateAction<RouteDraft>>;
  submitAttempted: boolean;
  channels: readonly NotifyChannelInfo[];
  saving: boolean;
  onClose: () => void;
  onSave: () => void;
}

/** 创建 / 编辑路由弹窗 */
export function RouteFormDialog({ editing, draft, setDraft, submitAttempted, channels, saving, onClose, onSave }: RouteFormDialogProps) {
  const { t } = useI18n();
  const {
    nameErr,
    escalateAfterVal,
    priorityInvalid,
    groupWaitInvalid,
    repeatIntervalInvalid,
    escalateAfterInvalid,
    channelsMissing,
    escalateChannelsMissing,
  } = checkRouteDraft(draft);
  return (
    <Dialog
      open={editing !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        title={editing?.mode === "edit" ? t("alertDelivery.routes.edit") : t("alertDelivery.routes.create")}
        width="lg"
        footer={<FormDialogFooter onCancel={onClose} onSave={onSave} saveDisabled={saving} />}
      >
        <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-3 narrow:grid-cols-3">
              <label className="flex flex-col gap-1 narrow:col-span-2">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.name")}</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  aria-invalid={(submitAttempted || draft.name.length > 0) && nameErr ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 text-xs text-fg focus:border-accent focus:outline-none"
                />
                {(submitAttempted || draft.name.length > 0) && nameErr ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {nameErr === "control" ? t("alertDelivery.err.nameControl") : t("alertDelivery.err.nameLength")}
                  </span>
                ) : null}
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.priority")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.priorityText}
                  onChange={(e) => setDraft({ ...draft, priorityText: e.target.value })}
                  aria-invalid={priorityInvalid ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {priorityInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRequired")}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <Switch
                label={t("alertDelivery.routes.field.enabled")}
                checked={draft.enabled}
                onCheckedChange={(checked) => setDraft({ ...draft, enabled: checked })}
              />
              <Switch
                label={t("alertDelivery.routes.field.continueChain")}
                checked={draft.continueChain}
                onCheckedChange={(checked) => setDraft({ ...draft, continueChain: checked })}
              />
            </div>

            <div className="border-t border-line-subtle pt-3">
              <MatcherEditor
                label={t("alertDelivery.routes.field.matchers")}
                value={draft.matchers}
                onChange={(matchers) => setDraft({ ...draft, matchers })}
                allowEmpty
              />
            </div>

            <div className="border-t border-line-subtle pt-3">
              <ChannelChipPicker
                label={t("alertDelivery.routes.field.channels")}
                channels={channels}
                selectedIds={draft.channelIds}
                onToggle={(id) => setDraft({ ...draft, channelIds: toggleId(draft.channelIds, id) })}
                emptyHint={t("alertDelivery.routes.noChannelsHint")}
                error={submitAttempted && channelsMissing ? t("alertDelivery.err.minOneChannel") : undefined}
              />
            </div>

            <div className="grid grid-cols-1 gap-3 border-t border-line-subtle pt-3 narrow:grid-cols-3">
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.groupBy")}</span>
                <input
                  type="text"
                  value={draft.groupByText}
                  placeholder="topic, node_id"
                  onChange={(e) => setDraft({ ...draft, groupByText: e.target.value })}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.groupWait")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.groupWaitText}
                  onChange={(e) => setDraft({ ...draft, groupWaitText: e.target.value })}
                  aria-invalid={groupWaitInvalid ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {groupWaitInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRange", { min: 0, max: MAX_GROUP_WAIT_SEC })}
                  </span>
                ) : null}
              </label>
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.repeatInterval")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.repeatIntervalText}
                  onChange={(e) => setDraft({ ...draft, repeatIntervalText: e.target.value })}
                  aria-invalid={repeatIntervalInvalid ? true : undefined}
                  className="h-9 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {repeatIntervalInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRange", { min: 0, max: MAX_REPEAT_OR_ESCALATE_SEC })}
                  </span>
                ) : null}
              </label>
            </div>

            <div className="flex flex-col gap-2 border-t border-line-subtle pt-3">
              <label className="flex flex-col gap-1">
                <span className="type-label text-fg">{t("alertDelivery.routes.field.escalateAfter")}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.escalateAfterText}
                  onChange={(e) => setDraft({ ...draft, escalateAfterText: e.target.value })}
                  aria-invalid={escalateAfterInvalid ? true : undefined}
                  className="h-9 max-w-52 rounded-md border border-line bg-page px-3 font-mono text-xs text-fg focus:border-accent focus:outline-none"
                />
                {escalateAfterInvalid ? (
                  <span role="alert" className="text-2xs text-state-danger">
                    {t("alertDelivery.err.intRange", { min: 0, max: MAX_REPEAT_OR_ESCALATE_SEC })}
                  </span>
                ) : null}
              </label>
              {escalateAfterVal !== null && escalateAfterVal > 0 ? (
                <ChannelChipPicker
                  label={t("alertDelivery.routes.field.escalateChannels")}
                  channels={channels}
                  selectedIds={draft.escalateChannelIds}
                  onToggle={(id) =>
                    setDraft({ ...draft, escalateChannelIds: toggleId(draft.escalateChannelIds, id) })
                  }
                  emptyHint={t("alertDelivery.routes.noChannelsHint")}
                  error={
                    escalateChannelsMissing ? t("alertDelivery.err.escalateChannelsRequired") : undefined
                  }
                />
              ) : null}
            </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
