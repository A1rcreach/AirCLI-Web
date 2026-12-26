import type { MessageKey } from "../../i18n/locale";
import type { ErrorCode } from "../../contract/contract";

/** 错误码的一句话说明；Record 按契约的 ErrorCode 穷举，契约新增错误码时这里会编译不过 */
const ERROR_CODE_TITLES: Record<ErrorCode, MessageKey> = {
  "AIR-CONFLICT": "error.code.conflict",
  "AIR-CONTRACT": "error.code.contract",
  "AIR-DENIED": "error.code.denied",
  "AIR-COMMAND-FAILED": "error.code.commandFailed",
  "AIR-INTERNAL": "error.code.internal",
  "AIR-INTERRUPTED": "error.code.interrupted",
  "AIR-INVALID": "error.code.invalid",
  "AIR-NOT-FOUND": "error.code.notFound",
  "AIR-UNAVAILABLE": "error.code.unavailable",
  "AIR-SERVICE-FAILED": "error.code.serviceFailed",
  "AIR-SAFETY-CHECK": "error.code.safetyCheck",
  "AIR-UNSUPPORTED": "error.code.unsupported",
};
/** 已知契约错误码对应的一句话说明键；未知或缺失错误码返回 null */
export function errorCodeTitleKey(code: string | null | undefined): MessageKey | null {
  return code && Object.hasOwn(ERROR_CODE_TITLES, code) ? ERROR_CODE_TITLES[code as ErrorCode] : null;
}
