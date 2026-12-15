import type { SettingHint } from "../../settings";

// 服务模块的展示提示：列表宽度按像素显示（分隔条拖动时写这一项）
export const serviceSettingHints = [{ key: "service.list_width", format: "pixels" }] as const satisfies readonly SettingHint[];
