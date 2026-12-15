import { useContext, useState } from "react";
import { Plus } from "lucide-react";
import { useI18n } from "../../i18n/i18n-context";
import type { MessageKey } from "../../i18n/locale";
import { serviceKinds } from "../../contract/contract";
import { Button } from "../../components/base/Button";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { Select } from "../../components/base/Select";
import { Skeleton } from "../../components/base/Skeleton";
import { useToast } from "../../components/base/toast-context";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { InlineError } from "../../components/composite/InlineError";
import { ListDetailContext } from "../../components/composite/list-detail";
import { dataOf, useResource } from "../../primitive/async";
import { describeCause, useAvailability } from "../../access";
import { useNavigation } from "../../routing";
import { parseCommandLine, parsePorts, serviceNameProblem } from "./model";
import type { CreateRequest } from "./source";
import { useServicesSource } from "./services-source-context";

/** “新建”按钮：打开 /services/new；没有 service.create 的权限时不可点并写原因 */
export function NewServiceButton({ variant = "secondary" }: { variant?: "secondary" | "primary" }) {
  const i18n = useI18n();
  const { t } = i18n;
  const a = useAvailability("service.create");
  const { navigate } = useNavigation();
  const reason = a.state === "unavailable" ? describeCause(a.cause, i18n) : a.state === "pending" ? t("access.pending") : undefined;
  return (
    <Button variant={variant} size="sm" icon={<Plus aria-hidden className="size-3.5" />} unavailableReason={reason} onClick={() => void navigate({ to: "/services/new" })}>
      {t("services.create")}
    </Button>
  );
}

/**
 * 新建服务（对话框，/services/new）：为 airctl 托管的 systemd 服务写契约（service.create）。
 * 只填名字、类型、说明、启动命令和监听端口；运行身份、重启策略、加固、期望状态由后端补默认值。
 * 新建的只是契约，还没安装；之后可以把进程收养进它，或在命令行安装。类型的可选值来自契约（serviceKinds）。
 * 名字的格式和保留名即时提示、重名按服务列表即时提示，最终以服务端为准；服务端的拒绝贴在表单里（InlineError）。
 */
export function CreateServiceDialog() {
  const i18n = useI18n();
  const { t } = i18n;
  const { navigate } = useNavigation();
  const a = useAvailability("service.create");
  const close = () => void navigate({ to: "/services" });
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : close())}>
      {a.state === "available" ? (
        <CreateForm onClose={close} />
      ) : (
        <DialogContent title={t("services.create.title")} footer={<Button onClick={close}>{t("common.close")}</Button>}>
          {a.state === "unavailable" ? describeCause(a.cause, i18n) : <Skeleton className="h-10 w-full" />}
        </DialogContent>
      )}
    </Dialog>
  );
}

function CreateForm({ onClose }: { onClose: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const source = useServicesSource();
  const { navigate } = useNavigation();
  const toast = useToast();
  const list = useContext(ListDetailContext);
  const services = useResource((signal) => source.list(signal), [source]);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<string>(serviceKinds[0]);
  const [description, setDescription] = useState("");
  const [command, setCommand] = useState("");
  const [portText, setPortText] = useState("");
  const [error, setError] = useState<unknown>(null);
  const argv = parseCommandLine(command);
  const ports = parsePorts(portText);
  const nameProblem = name ? (serviceNameProblem(name) ?? (dataOf(services)?.some((s) => s.name === name) ? "taken" : null)) : null;
  const commandProblem = command.trim() && !argv ? "services.create.command.unclosed" : null;
  const request: CreateRequest | null = name && !nameProblem && argv && ports ? { name, kind, description: description.trim(), argv, ports } : null;
  const missing = !name ? t("services.create.needName") : nameProblem ? t(("services.name." + nameProblem) as MessageKey) : !command.trim() ? t("services.create.needCommand") : !argv ? t("services.create.command.unclosed") : !ports ? t("services.create.ports.invalid") : undefined;
  const create = async () => {
    if (!request) return;
    setError(null);
    try {
      await source.create(request);
    } catch (err) {
      setError(err);
      return;
    }
    toast({ title: t("services.create.done", { name: request.name }), tone: "success" });
    list?.reload();
    void navigate({ to: "/services/$name", params: { name: request.name } });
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
          <ActionButton op="service.create" resource={request?.name} variant="primary" blocked={missing} question={request ? t("services.create.question", { name: request.name }) : undefined} onRun={() => void create()}>
            {t("services.create.submit")}
          </ActionButton>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField label={t("services.name")} mono spellCheck={false} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} description={t("services.name.hint")} error={nameProblem ? t(("services.name." + nameProblem) as MessageKey) : undefined} />
        <Select label={t("services.spec.kind")} value={kind} onValueChange={setKind} options={serviceKinds.map((k) => ({ value: k, label: k }))} />
        <TextField label={t("services.create.command")} mono spellCheck={false} autoComplete="off" placeholder="./run.sh --port 8080" value={command} onChange={(e) => setCommand(e.target.value)} description={t("services.create.command.hint")} error={commandProblem ? t(commandProblem) : undefined} />
        <TextField label={t("services.create.ports")} mono optional inputMode="numeric" autoComplete="off" placeholder="8080, 9090" value={portText} onChange={(e) => setPortText(e.target.value)} error={ports ? undefined : t("services.create.ports.invalid")} />
        <TextField label={t("services.spec.description")} optional maxLength={200} autoComplete="off" value={description} onChange={(e) => setDescription(e.target.value)} />
        {error ? <InlineError error={error} /> : null}
      </div>
    </DialogContent>
  );
}
