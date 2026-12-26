import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../../testing/render-with-providers";
import { OrderedListControl } from "./OrderedListControl";

const names: Record<string, string> = { time: "时间", op: "操作", result: "结果" };
const label = (v: string) => names[v] ?? v;

describe("有序多选（列配置）", () => {
  it("上移、下移、移除、添加都给出新的有序列表；最后一项不能移除", async () => {
    const onChange = vi.fn();
    const { unmount } = await renderWithProviders(<OrderedListControl value={["time", "op"]} options={["time", "op", "result"]} label={label} disabled={false} labelId="x" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "下移 时间" }));
    expect(onChange).toHaveBeenLastCalledWith(["op", "time"]);
    await userEvent.click(screen.getByRole("button", { name: "不显示 操作" }));
    expect(onChange).toHaveBeenLastCalledWith(["time"]);
    await userEvent.click(screen.getByRole("button", { name: "显示 结果" }));
    expect(onChange).toHaveBeenLastCalledWith(["time", "op", "result"]);
    expect(screen.getByRole("button", { name: "上移 时间" })).toHaveProperty("disabled", true);
    unmount();
    await renderWithProviders(<OrderedListControl value={["time"]} options={["time", "op", "result"]} label={label} disabled={false} labelId="x" onChange={onChange} />);
    expect(screen.getByRole("button", { name: "不显示 时间" })).toHaveProperty("disabled", true);
  });
});
