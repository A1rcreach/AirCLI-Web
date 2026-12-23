import { queryKeys, useHostQuery } from "../../api";
import { useSources } from "../../app/sources-context";

/** 只读主机用户列表查询（供 host-groups 等跨模块页面按权限消费，避免直接穿透 useSources().hostUsers）。 */
export function useHostUsersList(enabled = true) {
  const source = useSources().hostUsers;
  return useHostQuery((n) => queryKeys.host.users.list(n), (signal) => source.list(signal), { enabled });
}
