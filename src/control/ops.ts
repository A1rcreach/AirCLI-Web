import type { OpName as ContractOp } from "../contract/contract";

/**
 * 网页要调用、契约里还没有的 op：插件的清单与权限决定（插件权限设计稿第 9.1 节，排在后端的后续批次）。
 * 后端加上以后从这里删掉，它们就并进契约的 op 名里。
 */
export type PlannedOp = "plugin.list" | "plugin.permission.grant" | "plugin.permission.deny";

/** op 名：契约里的全部 op 加上 PlannedOp；改名或删掉的 op 在编译期就报错。 */
export type OpName = ContractOp | PlannedOp;
