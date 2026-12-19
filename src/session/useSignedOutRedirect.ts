import { useEffect, useRef } from "react";
import { useCurrentRoute, useNavigation } from "../routing";
import { safeRedirect } from "./redirect";
import { useSession } from "./session-context";

function isLoginPath(pathname: string): boolean {
  return pathname === "/login" || pathname.startsWith("/login/");
}

/** 外框里挂一次：会话失效时带着当前地址去登录页，登录后回来。 */
export function useSignedOutRedirect() {
  const session = useSession();
  const { navigate } = useNavigation();
  const { pathname, href } = useCurrentRoute();
  const routeRef = useRef({ pathname, href });

  useEffect(() => {
    routeRef.current = { pathname, href };
  });

  useEffect(
    () =>
      session.onSignedOut(() => {
        if (isLoginPath(routeRef.current.pathname)) return;
        const target = safeRedirect(routeRef.current.href);
        void navigate({ to: "/login", search: { redirect: target }, replace: true });
      }),
    [session, navigate],
  );
}
