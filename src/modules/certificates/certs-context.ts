import { createContext, useContext } from "react";

/** 列表页给详情子路由的两件事：删除后重读列表、登记选中项（表格高亮） */
export interface CertsPageLink {
  reload: () => void;
  setSelected: (name: string | null) => void;
}

export const CertsContext = createContext<CertsPageLink | null>(null);

export function useCertsPage(): CertsPageLink {
  const v = useContext(CertsContext);
  if (!v) throw new Error("证书详情必须在证书列表页内渲染");
  return v;
}
