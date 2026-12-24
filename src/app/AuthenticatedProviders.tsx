import type { ReactNode } from "react";
import { AccessProvider } from "../access";
import { EventQueryBridge } from "../events/query-bridge";
import { TemplateNoticeProvider } from "../modules/identity/TemplateNotice";
import { InboxProvider } from "../modules/notifications/InboxProvider";
import { SettingsSync } from "../settings";
import { useSources } from "./sources-context";
import { ThemeLab } from "../layout/theme-lab/ThemeLab";

/**
 * 已登录业务壳层专属 Provider 边界（仅在 /_shell 布局内挂载）：
 * 统一收口所有会发起已认证后端请求或打开 SSE 的同步器，确保 /login 等公开页零后台 401 请求。
 */
export function AuthenticatedProviders({ children }: { children: ReactNode }) {
  const s = useSources();
  return (
    <>
      <SettingsSync />
      <AccessProvider store={s.access}>
        <TemplateNoticeProvider source={s.template}>
          <InboxProvider source={s.notifications}>
            <EventQueryBridge />
            {children}
            <ThemeLab />
          </InboxProvider>
        </TemplateNoticeProvider>
      </AccessProvider>
    </>
  );
}
