import type { LoginParams, LoginResult } from "../control";
import type { SessionSource, SignInSession } from "./source";

/** 测试用登录会话：当前登录的账号是 zhu（sessions 不带 account 时返回 zhu 的） */
export function signInSession(p: Partial<SignInSession>): SignInSession {
  return { id: "s1", account: "zhu", via: "web", createdAt: 1_766_000_000, lastSeenAt: 1_766_000_100, expiresAt: 1_766_086_400, current: false, ...p };
}

/** 会话替身：login 的行为由测试给出；signOut() 模拟一次 401；登录会话是内存数据，结束会话改动它并记下调用。 */
export function createTestSessionSource(login: (p: LoginParams) => Promise<LoginResult> = async (p) => ({ account: p.account, expiresAt: 0 }), sessions: SignInSession[] = []) {
  let signedOut = false;
  const listeners = new Set<() => void>();
  const calls: LoginParams[] = [];
  const data = { sessions: [...sessions] };
  const sessionCalls: string[] = [];
  const source: SessionSource & { calls: LoginParams[]; sessionCalls: string[]; data: typeof data; signOut(): void } = {
    calls,
    sessionCalls,
    data,
    async login(p) {
      calls.push(p);
      const result = await login(p);
      signedOut = false;
      return result;
    },
    logout: async () => undefined,
    sessions: async (account) => {
      sessionCalls.push("list " + (account ?? ""));
      return data.sessions.filter((s) => s.account === (account ?? "zhu")).sort((a, b) => b.createdAt - a.createdAt);
    },
    revoke: async (id) => {
      sessionCalls.push("revoke " + id);
      if (!data.sessions.some((s) => s.id === id)) throw new Error("AIR-NOT-FOUND");
      data.sessions = data.sessions.filter((s) => s.id !== id);
    },
    revokeAll: async (account) => {
      sessionCalls.push("revoke-all " + account);
      data.sessions = data.sessions.filter((s) => s.account !== account);
    },
    onSignedOut(l) {
      listeners.add(l);
      if (signedOut) l();
      return () => listeners.delete(l);
    },
    signOut() {
      if (signedOut) return;
      signedOut = true;
      listeners.forEach((l) => l());
    },
  };
  return source;
}
