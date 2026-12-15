import type { LoginParams, LoginResult } from "../ctl";
import type { SessionSource } from "./source";

/** 会话替身：login 的行为由测试给出；signOut() 模拟一次 401。 */
export function createTestSessionSource(login: (p: LoginParams) => Promise<LoginResult> = async (p) => ({ user: p.user, expiresAt: 0 })) {
  const listeners = new Set<() => void>();
  const calls: LoginParams[] = [];
  const source: SessionSource & { calls: LoginParams[]; signOut(): void } = {
    calls,
    login: (p) => {
      calls.push(p);
      return login(p);
    },
    logout: async () => undefined,
    onSignedOut(l) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    signOut: () => listeners.forEach((l) => l()),
  };
  return source;
}
