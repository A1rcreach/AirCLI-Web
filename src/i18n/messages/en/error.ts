import { error as errorZh } from "../zh-CN/error";

export const error: Record<keyof typeof errorZh, string> = {
  "error.requestId": "Request ID {id}",
  "error.offline": "The control service is unreachable; the request may not have been sent or its result is unknown. Check once the connection is back before retrying.",
  "error.code.conflict": "Conflicts with the current state",
  "error.code.contract": "The console and the control service are different versions",
  "error.code.denied": "Not permitted",
  "error.code.commandFailed": "The command failed",
  "error.code.internal": "The control service failed internally",
  "error.code.interrupted": "The operation was interrupted",
  "error.code.invalid": "The request is not valid",
  "error.code.notFound": "Not found",
  "error.code.unavailable": "Temporarily unavailable",
  "error.code.serviceFailed": "The service failed",
  "error.code.safetyCheck": "Refused by a safety check",
  "error.code.unsupported": "Not supported",
};
