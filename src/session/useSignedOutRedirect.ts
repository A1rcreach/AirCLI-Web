import { useEffect } from "react";
import { useCurrentRoute, useNavigation } from "../routing";
import { useSession } from "./session-context";

/** 外框里挂一次：会话失效时带着当前地址去登录页，登录后回来。 */
export function useSignedOutRedirect() {
  const session = useSession();
  const { navigate } = useNavigation();
  const { href } = useCurrentRoute();
  useEffect(() => session.onSignedOut(() => void navigate({ to: "/login", search: { redirect: href }, replace: true })), [session, navigate, href]);
}
