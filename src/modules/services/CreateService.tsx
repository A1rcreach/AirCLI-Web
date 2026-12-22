import { useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { Plus } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Skeleton } from "../../primitive/loading";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { useHostQuery, queryMatchers, useActionMutation, queryKeys } from "../../api";
import { useSources } from "../../app/sources-context";
import { describeCause, useAvailability } from "../../access";
import { useCurrentHostId, useNavigation } from "../../routing";
import { parseCommandLine, parsePorts, serviceNameProblem } from "./model";
import { systemdSpec, type CreateRequest } from "./source";
import { TemplateCreate } from "./CreateFromTemplate";
import { PlacementFields } from "./PlacementFields";
import { useServiceRoots } from "../monitoring/public";
import { defaultHome, placementProblem } from "../monitoring/public";

/** “新建”按钮：打开 /services/new；没有 service.create 的权限时不可点并写原因 */
export function NewServiceButton({ variant = "secondary" }: { variant?: "secondary" | "primary" }) {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability("service.create");
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  return (
    <Button variant={variant} size="sm" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={reason} onClick={() => void navigate({ to: "/hosts/$hostId/services/new", params: { hostId } })}>
      {t("services.create")}
    </Button>
  );
}

/**
 * 新建服务（对话框，/services/new）：先是“从模板开始”（内置的 nginx / redis / registry 受管容器契约，见 CreateFromTemplate），
 * 也可以切到“自定义”，为 airctl 托管的 systemd 服务写契约。两种都只调用 service.create。
 * 只填名字、服务目录的位置（服务根与分组，可选的根来自后端，默认内建根 services）、说明、启动命令和监听端口；运行身份、重启策略、加固、期望状态由后端补默认值。
 * 新建的只是契约，还没安装；之后可以把进程收养进它，或在命令行安装。
 * 名字的格式和保留名即时提示、重名按服务列表即时提示，最终以服务端为准；服务端的拒绝贴在表单里（InlineError）。
 */
export function CreateServiceDialog() {
  const i18n = useI18n();
  const { t } = i18n;
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const a = useAvailability("service.create");
  const close = () => void navigate({ to: "/hosts/$hostId/services", params: { hostId } });
  const [mode, setMode] = useState<"template" | "custom">("template");
  const modes = (
    <div role="tablist" aria-label={t("services.create.mode")} className="inline-flex self-start rounded-md border border-line-subtle bg-inset p-0.5">
      {(["template", "custom"] as const).map((m) => (
        <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)} className={clsx("rounded-sm px-3 py-1 text-xs transition-colors duration-fast", mode === m ? "bg-raised text-fg shadow-sm" : "text-fg-tertiary hover:text-fg")}>
          {t(("services.create.mode." + m) as MessageKey)}
        </button>
      ))}
    </div>
  );
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      {a.state === "available" ? (
        mode === "template" ? <TemplateCreate modes={modes} onClose={close} /> : <CreateForm modes={modes} onClose={close} />
      ) : (
        <DialogContent title={t("services.create.title")} footer={<Button onClick={close}>{t("common.close")}</Button>}>
          {a.state === "unavailable" ? describeCause(a.cause, i18n) : <Skeleton className="h-10 w-full" />}
        </DialogContent>
      )}
    </Dialog>
  );
}

function CreateForm({ modes, onClose }: { modes: ReactNode; onClose: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { services: source } = useSources();
  const { navigate } = useNavigation();
  const hostId = useCurrentHostId();
  const services = useHostQuery((n) => queryKeys.host.services.list(n), (signal) => source.list(signal));
  const [name, setName] = useState("");
  const roots = useServiceRoots();
  // home 为 null 时跟着后端的默认根（根列表读到之前还不知道是哪个）
  const [place, setPlace] = useState<{ home: string | null; group: string }>({ home: null, group: "" });
  const home = place.home ?? defaultHome(roots);
  const [description, setDescription] = useState("");
  const [command, setCommand] = useState("");
  const [portText, setPortText] = useState("");
  const [error, setError] = useState<unknown>(null);
  const argv = parseCommandLine(command);
  const ports = parsePorts(portText);
  const nameProblem = name ? (serviceNameProblem(name) ?? (services.data?.some((s) => s.name === name) ? "taken" : null)) : null;
  const commandProblem = command.trim() && !argv ? "services.create.command.unclosed" : null;
  const placeProblem = roots ? placementProblem(roots, home, place.group) : "root";
  const request: CreateRequest | null = name && !nameProblem && !placeProblem && argv && ports ? { name, home, group: place.group, description: description.trim(), argv, ports } : null;
  const missing = !name ? t("services.create.needName") : nameProblem ? t(("services.name." + nameProblem) as MessageKey) : placeProblem ? t("services.placement.fix") : !command.trim() ? t("services.create.needCommand") : !argv ? t("services.create.command.unclosed") : !ports ? t("services.create.ports.invalid") : undefined;
  const createService = useActionMutation({
    mutationFn: (req: CreateRequest) => source.create(systemdSpec(req)),
    success: (_d, req) => t("services.create.done", { name: req.name }),
    errorToast: false,
    invalidate: [queryMatchers.hostServices, queryMatchers.hostDashboardServices],
    onSuccess: (_d, req) => void navigate({ to: "/hosts/$hostId/services/$name", params: { hostId, name: req.name } }),
    onError: (err) => setError(err.cause),
  });
  const create = async () => {
    if (!request) return;
    setError(null);
    await createService.run(request);
  };
  return (
    <DialogContent
      title={t("services.create.title")}
      description={t("services.create.desc")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <ActionButton op="service.create" resource={request?.name} params={request ? systemdSpec(request) : undefined} variant="primary" blocked={missing} question={request ? t("services.create.question", { name: request.name }) : undefined} onRun={() => void create()}>
            {t("services.create.submit")}
          </ActionButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {modes}
        <TextField label={t("services.name")} mono spellCheck={false} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} description={t("services.name.hint")} error={nameProblem ? t(("services.name." + nameProblem) as MessageKey) : undefined} />
        <PlacementFields roots={roots} name={name} home={home} group={place.group} onChange={setPlace} />
        <TextField label={t("services.create.command")} mono spellCheck={false} autoComplete="off" placeholder="./run.sh --port 8080" value={command} onChange={(e) => setCommand(e.target.value)} description={t("services.create.command.hint")} error={commandProblem ? t(commandProblem) : undefined} />
        <TextField label={t("services.create.ports")} mono optional inputMode="numeric" autoComplete="off" placeholder="8080, 9090" value={portText} onChange={(e) => setPortText(e.target.value)} error={ports ? undefined : t("services.create.ports.invalid")} />
        <TextField label={t("services.spec.description")} optional maxLength={200} autoComplete="off" value={description} onChange={(e) => setDescription(e.target.value)} />
        {error ? <InlineError error={error} /> : null}
      </div>
    </DialogContent>
  );
}
