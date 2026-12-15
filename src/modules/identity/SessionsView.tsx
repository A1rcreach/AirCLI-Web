import { PlannedBody } from "../PlannedPage";
import { IdentityScaffold } from "./IdentityScaffold";

/** /identity/sessions：后端没有列出或吊销会话的 op，也没有排进批次；只放规划信息结构。 */
export function SessionsView() {
  return (
    <IdentityScaffold section="sessions">
      <PlannedBody
        sections={[
          {
            title: { "zh-CN": "登录会话", en: "Sign-in sessions" },
            items: [
              { "zh-CN": "每个账号的网页会话：入口、来源地址、签发与到期时间", en: "Web sessions per account: entry, address, issued and expiry" },
              { "zh-CN": "远程 CLI 会话与 OIDC 签发的令牌", en: "Remote CLI sessions and OIDC-issued tokens" },
              { "zh-CN": "单个吊销、按账号全部吊销（高危）", en: "Revoke one, or all of an account (risky)" },
            ],
          },
        ]}
      />
    </IdentityScaffold>
  );
}
