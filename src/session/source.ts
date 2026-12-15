import type { CtlTransport, LoginParams, LoginResult } from "../ctl";

/** 一个登录会话：网页登录和远程 CLI 的令牌各一个；令牌本身不下发 */
export interface SignInSession {
  id: string;
  user: string;
  /** 入口：web、cli-remote… */
  via: string;
  createdAt: number;
  /** 后端至多每 60 秒更新一次 */
  lastSeenAt: number;
  expiresAt: number;
  /** 发出这次请求的就是这个会话 */
  current: boolean;
}

/** 会话：登录、登出、“会话已失效”的通知（任一请求返回 401），以及登录会话的列出与结束。 */
export interface SessionSource {
  login(params: LoginParams): Promise<LoginResult>;
  logout(): Promise<void>;
  /** identity.session.list：新的在前；user 不给是自己的，给了是那个账号的（要 admin） */
  sessions(user: string | undefined, signal?: AbortSignal): Promise<readonly SignInSession[]>;
  /** identity.session.revoke：结束一个会话，它的令牌从下一个请求起被拒（自己的或 admin） */
  revoke(id: string): Promise<void>;
  /** identity.session.revoke_all：结束一个账号的全部会话（含网页和远程 CLI），只给管理员；后端对自己的账号也照做，页面不提供 */
  revokeAll(user: string): Promise<void>;
  /** 会话失效时通知；订阅时如果已经失效，立刻通知一次（启动时的首个请求可能早于订阅） */
  onSignedOut(listener: () => void): () => void;
}

interface WireSession { id: string; user: string; via: string; created_at: number; last_seen_at: number; expires_at: number; current: boolean }

export function createCtlSessionSource(transport: CtlTransport): SessionSource {
  let signedOut = false;
  const listeners = new Set<() => void>();
  transport.onResponse(({ status }) => {
    if (status !== 401) return;
    signedOut = true;
    listeners.forEach((l) => l());
  });
  return {
    login: (params) => transport.login(params),
    logout: () => transport.logout(),
    async sessions(user, signal) {
      const { result } = await transport.call<{ sessions: WireSession[] | null }>("identity.session.list", user ? { user } : {}, { signal });
      return (result.sessions ?? []).map((s) => ({ id: s.id, user: s.user, via: s.via, createdAt: s.created_at, lastSeenAt: s.last_seen_at, expiresAt: s.expires_at, current: s.current }));
    },
    revoke: async (id) => void (await transport.call("identity.session.revoke", { id })),
    revokeAll: async (user) => void (await transport.call("identity.session.revoke_all", { user })),
    onSignedOut(listener) {
      listeners.add(listener);
      if (signedOut) listener();
      return () => listeners.delete(listener);
    },
  };
}
