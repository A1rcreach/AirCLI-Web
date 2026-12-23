import type { extensions, OpName, OpParams, OpResults } from "../contract/contract";

/** op 名就是契约里的 op 名：改名或删掉的 op 在编译期就报错。 */
export type { OpName, OpParams, OpResults };

/** 契约 extensions 表声明的运行时/服务扩展 op（runtime.ext.* / service.ext.*） */
export type ExtOpName = (typeof extensions)[number]["op"];

/** 契约驱动扩展表单经 schema 校验后发出的参数表 */
export type ExtCallParams = Readonly<Record<string, string | boolean | number | readonly string[]>>;
