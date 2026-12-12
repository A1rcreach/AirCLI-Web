import { FolderTree } from "lucide-react";
import type { ModuleManifest } from "../module-manifest";

export const filesModule: ModuleManifest = {
  id: "files",
  path: "/files",
  titleKey: "module.files",
  descriptionKey: "module.files.desc",
  icon: FolderTree,
  group: "observe",
  readPermission: "file.read",
  sections: [
    { title: { "zh-CN": "目录树", en: "Tree" }, items: [{ "zh-CN": "受管目录，左树右内容，各自滚动", en: "Managed dirs, tree + content, separate scroll" }] },
    { title: { "zh-CN": "查看与编辑", en: "View & edit" }, items: [{ "zh-CN": "只读查看、受控编辑、保存前差异", en: "View, controlled edit, diff before save" }] },
  ],
};
