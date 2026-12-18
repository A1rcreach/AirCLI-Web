import { useState } from "react";
import { useI18n } from "../../i18n/i18n-context";
import { Dialog, DialogContent } from "../../components/base/Dialog";
import { TextField } from "../../components/base/TextField";
import { ActionButton } from "../../components/composite/ActionButton";
import { useRunAction } from "../../components/composite/run-action";
import { useSources } from "../../app/sources-context";
import type { NodeRecord } from "./source";

/** 改名与标签的对话框：两项各自保存（各自一次授权判定与审计），保存后通知详情页重读。 */
export function NodeEditDialog({ node, open, onOpenChange, onSaved }: { node: NodeRecord; open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const { t } = useI18n();
  const source = useSources().nodes;
  const run = useRunAction();
  const [name, setName] = useState(node.name);
  const [labelsText, setLabelsText] = useState(() => labelLines(node.labels));
  const id = node.id;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setName(node.name);
          setLabelsText(labelLines(node.labels));
        }
        onOpenChange(next);
      }}
    >
      <DialogContent title={t("nodes.edit.title")} description={node.id}>
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-3">
            <TextField label={t("nodes.col.name")} value={name} onChange={(e) => setName(e.target.value)} />
            <div className="flex justify-end">
              <ActionButton
                op="node.rename"
                resource={id}
                variant="primary"
                onRun={() =>
                  void run(async () => {
                    await source.rename(id, name.trim());
                    onSaved();
                  }, t("nodes.edit.renamed"))
                }
              >
                {t("nodes.edit.rename")}
              </ActionButton>
            </div>
          </section>
          <section className="flex flex-col gap-3 border-t border-line-subtle pt-5">
            <TextField label={t("nodes.edit.labels")} description={t("nodes.edit.labelsHint")} mono value={labelsText} onChange={(e) => setLabelsText(e.target.value)} />
            <div className="flex justify-end">
              <ActionButton
                op="node.labels.set"
                resource={id}
                variant="primary"
                onRun={() =>
                  void run(async () => {
                    const labels: Record<string, string> = {};
                    for (const line of labelsText.split(/\n|,/)) {
                      const i = line.indexOf("=");
                      if (i > 0) labels[line.slice(0, i).trim()] = line.slice(i + 1).trim();
                    }
                    await source.setLabels(id, labels);
                    onSaved();
                  }, t("nodes.edit.labelsSet"))
                }
              >
                {t("nodes.edit.setLabels")}
              </ActionButton>
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const labelLines = (labels: Record<string, string>) =>
  Object.entries(labels)
    .map(([k, v]) => k + "=" + v)
    .join(", ");
