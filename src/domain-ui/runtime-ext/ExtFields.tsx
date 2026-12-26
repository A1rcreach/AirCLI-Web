import { useI18n } from "../../i18n/i18n-context";
import { ListField } from "../../components/base/ListField";
import { Select } from "../../components/base/Select";
import { Switch } from "../../components/base/Switch";
import { TextField } from "../../components/base/TextField";
import type { ExtParam, ParamCheck } from "./ext-contract";
import type { ExtFormState } from "./use-ext-form";

export function ExtFields({ params, form, labelBase, options = {}, disabled }: { params: readonly ExtParam[]; form: ExtFormState; labelBase: string; options?: Readonly<Record<string, readonly string[]>>; disabled?: boolean }) {
  const { t, tOr } = useI18n();
  const problemText = (c: ParamCheck, p: ExtParam) =>
    c.problem === "required"
      ? t("services.ext.param.required")
      : c.problem === "int"
        ? t("services.ext.param.int")
        : c.problem === "min"
          ? t("services.ext.param.min", { min: p.min ?? 0 })
          : c.problem === "max"
            ? t("services.ext.param.max", { max: p.max ?? 0 })
            : c.problem === "enum"
              ? t("services.ext.param.enum")
              : undefined;
  return (
    <>
      {params.map((p, i) => {
        const base = labelBase + "." + p.name;
        const label = tOr(base, p.name);
        const desc = tOr(base + ".desc", "");
        const v = form.values[p.name];
        const c = form.checked[i];
        const err = c && (c.problem !== "required" || form.touched.has(p.name)) ? problemText(c, p) : undefined;
        if (p.kind === "bool") return <Switch key={p.name} label={label} description={desc || undefined} disabled={disabled} checked={v === true} onCheckedChange={(on) => form.set(p.name, on)} />;
        if (p.kind === "list") return <ListField key={p.name} label={label} optional={!p.required} mono disabled={disabled} description={desc || t("field.list.hint")} error={err} value={Array.isArray(v) ? v : []} onChange={(next) => form.set(p.name, next)} />;
        const choices = p.kind === "enum" ? p.values : options[p.name];
        const text = typeof v === "string" ? v : "";
        if (choices) {
          return <Select key={p.name} label={label} description={desc || undefined} error={err} disabled={disabled} placeholder={t("services.ext.param.pick")} value={text || undefined} onValueChange={(next) => form.set(p.name, next)} options={choices.map((o) => ({ value: o, label: o }))} />;
        }
        const hint = p.kind === "secret_ref" ? [desc, t("services.ext.param.secretRef")].filter(Boolean).join(" ") : desc;
        return (
          <TextField
            key={p.name}
            label={label}
            optional={!p.required}
            mono
            disabled={disabled}
            type={p.kind === "int" ? "number" : undefined}
            inputMode={p.kind === "int" ? "numeric" : undefined}
            min={p.kind === "int" ? p.min : undefined}
            max={p.kind === "int" ? p.max : undefined}
            spellCheck={false}
            autoComplete="off"
            description={hint || undefined}
            error={err}
            value={text}
            onChange={(e) => form.set(p.name, e.target.value)}
          />
        );
      })}
    </>
  );
}
