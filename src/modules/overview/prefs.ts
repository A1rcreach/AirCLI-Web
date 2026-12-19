import { createStorageStore, enumCodec, STORAGE_KEYS, useStorageValue } from "../../primitive/storage";

export type OverviewHostView = "grid" | "list";
export type OverviewMapMode = "2d" | "3d";

const VIEWS: readonly OverviewHostView[] = ["grid", "list"];
const MAP_MODES: readonly OverviewMapMode[] = ["2d", "3d"];

export const overviewHostViewStore = createStorageStore<OverviewHostView>({
  key: STORAGE_KEYS.overviewHostView,
  fallback: "grid",
  codec: enumCodec(VIEWS),
});

export function useOverviewHostView(): OverviewHostView {
  return useStorageValue(overviewHostViewStore);
}

export function setOverviewHostView(view: OverviewHostView): void {
  overviewHostViewStore.set(view);
}

export function resetOverviewHostView(): void {
  overviewHostViewStore.remove();
}

export const overviewMapModeStore = createStorageStore<OverviewMapMode>({
  key: STORAGE_KEYS.overviewMapMode,
  fallback: "2d",
  codec: enumCodec(MAP_MODES),
});

export function useOverviewMapMode(): OverviewMapMode {
  return useStorageValue(overviewMapModeStore);
}

export function setOverviewMapMode(mode: OverviewMapMode): void {
  overviewMapModeStore.set(mode);
}

export function resetOverviewMapMode(): void {
  overviewMapModeStore.remove();
}
