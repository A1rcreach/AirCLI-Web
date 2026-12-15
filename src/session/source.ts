import type { CtlTransport, LoginParams, LoginResult } from "../ctl";

/** 会话：登录、登出，以及“会话已失效”的通知（任一请求返回 401）。 */
export interface SessionSource {
  login(params: LoginParams): Promise<LoginResult>;
  logout(): Promise<void>;
  /** 会话失效时通知；订阅时如果已经失效，立刻通知一次（启动时的首个请求可能早于订阅） */
  onSignedOut(listener: () => void): () => void;
}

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
    onSignedOut(listener) {
      listeners.add(listener);
      if (signedOut) listener();
      return () => listeners.delete(listener);
    },
  };
}
