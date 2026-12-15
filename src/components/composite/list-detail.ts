import { createContext, useContext, useEffect } from "react";

/** 列表页与它的详情子路由之间的约定：详情登记选中项（表格高亮），写操作后让列表重读。 */
export interface ListDetailLink {
  reload: () => void;
  setSelected: (key: string | null) => void;
}

export const ListDetailContext = createContext<ListDetailLink | null>(null);

/** 详情子路由用：挂载时登记 selectedKey，卸载时清掉；返回列表的重读函数。 */
export function useListDetail(selectedKey: string): ListDetailLink {
  const link = useContext(ListDetailContext);
  if (!link) throw new Error("详情子路由必须渲染在列表页的 ListDetailContext 内");
  const { setSelected } = link;
  useEffect(() => {
    setSelected(selectedKey);
    return () => setSelected(null);
  }, [selectedKey, setSelected]);
  return link;
}
