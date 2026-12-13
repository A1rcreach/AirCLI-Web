import { SettingsPanel } from "../../settings";
import type { SettingsSearch } from "./search";

export function SettingsPage({ category, search }: { category: string; search: SettingsSearch }) {
  return <SettingsPanel category={category} scope={search.scope === "system" ? "system" : "user"} />;
}
