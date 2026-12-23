import type { BadgeTone } from "../../components/base/Badge";
import type { MessageKey } from "../../i18n/locale";
import type { HostUser } from "./source";
import type { HostSshdState } from "./sshd-source";

export const HOST_USER_KINDS = ["human", "bot", "system"] as const;
export type HostUserKind = (typeof HOST_USER_KINDS)[number];

const KIND_KEYS: Record<HostUserKind, MessageKey> = {
  human: "hostUsers.kind.human",
  bot: "hostUsers.kind.bot",
  system: "hostUsers.kind.system",
};

export function hostUserKindKey(kind: string): MessageKey | null {
  return kind in KIND_KEYS ? KIND_KEYS[kind as HostUserKind] : null;
}

const KEY_STATUS_META: Record<string, { readonly key: MessageKey; readonly tone: BadgeTone }> = {
  active: { key: "hostUsers.keys.status.active", tone: "success" },
  disabled: { key: "hostUsers.keys.status.disabled", tone: "warning" },
  staged: { key: "hostUsers.keys.status.staged", tone: "info" },
  revoked: { key: "hostUsers.keys.status.revoked", tone: "danger" },
};

export function sshKeyStatusMeta(status: string): { readonly key: MessageKey | null; readonly tone: BadgeTone } {
  const normalized = status.trim().toLowerCase();
  return KEY_STATUS_META[normalized] ?? { key: null, tone: "neutral" };
}

export function canToggleLogin(user: HostUser): boolean {
  return user.manageable && user.can_shell;
}

export function canGrantSudo(user: HostUser): boolean {
  return user.manageable && user.can_sudo && !user.disabled && !user.has_sudo;
}

export function canRevokeSudo(user: HostUser): boolean {
  return user.manageable && user.has_sudo;
}

export interface SshdEntry {
  readonly key: string;
  readonly value: string;
  readonly managed: boolean;
}

export function sortedSshdEntries(state: HostSshdState): readonly SshdEntry[] {
  const keys = new Set([...Object.keys(state.settings), ...Object.keys(state.managed)]);
  return [...keys]
    .sort((a, b) => a.localeCompare(b))
    .map((key) => ({
      key,
      value: state.settings[key] ?? state.managed[key] ?? "",
      managed: key in state.managed,
    }));
}
