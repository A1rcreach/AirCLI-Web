import { useCallback } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { useToast } from "../base/toast-context";
import { ControlError } from "../../control";

/** 执行一次写操作：成功给成功提示，失败给出错提示（含错误码与请求 ID）；返回是否成功。业务页的写都经它。 */
export function useRunAction() {
  const toast = useToast();
  const { t } = useI18n();
  return useCallback(
    async (run: () => Promise<unknown>, success: string): Promise<boolean> => {
      try {
        await run();
        toast({ title: success, tone: "success" });
        return true;
      } catch (err) {
        const controlError = err instanceof ControlError ? err : null;
        const detail = [err instanceof Error ? err.message : String(err), controlError?.code, controlError?.requestId && t("error.requestId", { id: controlError.requestId })].filter(Boolean).join(" · ");
        toast({ title: t("action.failed"), description: detail, tone: "danger" });
        return false;
      }
    },
    [toast, t],
  );
}
