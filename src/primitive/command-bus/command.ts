/** 命令面板里的一条命令：由命令总线汇总各贡献者后交给面板渲染。 */
export interface Command {
  id: string;
  label: string;
  /** 副标题（如域名、镜像、路径等），弱化显示并参与检索 */
  subtitle?: string;
  /** 轻量状态/分类徽章（如 running、已开启、当前） */
  badge?: string;
  group: string;
  keywords?: readonly string[];
  run: () => void;
  /** 有值时条目仍列出但不可执行，选中（悬停或键盘移到）时显示原因 */
  disabledReason?: string;
}
