import { session as sessionZh } from "../zh-CN/session";

export const session: Record<keyof typeof sessionZh, string> = {
  "session.signOut": "Sign out",
  "session.unknownAccount": "Unknown account",
  "session.created": "Signed in",
  "session.lastSeen": "Last active",
  "session.expires": "Expires",
  "session.current": "This session",
  "session.revoke": "End session",
  "session.revoked": "Session ended",
  "session.revokeAll": "End all sessions",
  "session.revokedAll": "All sessions of {account} ended",
  "session.revokeQuestion": "End this session of {account}? Its token is refused from the next request on.",
  "session.revokeOwnQuestion": "End this session? Its token is refused from the next request on.",
  "session.revokeCurrentQuestion": "End the current session? You will be signed out at once.",
  "session.empty": "No sign-in sessions.",
};
