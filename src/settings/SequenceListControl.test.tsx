import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "../testing/render-with-providers";
import { SequenceListControl } from "./SequenceListControl";

const targets = [{ id: "services", titleKey: "module.services" }, { id: "audit", titleKey: "module.audit" }] as const;

describe("两键跳转编辑器", () => {
  it("默认空；有冲突时提示且不保存，冲突消除后保存", async () => {
    const onChange = vi.fn();
    await renderWithProviders(<SequenceListControl value={["g s=services"]} targets={targets} reserved={[]} disabled={false} labelId="x" onChange={onChange} />);
    await userEvent.click(screen.getByRole("button", { name: "添加快捷键" }));
    const keys = screen.getAllByLabelText("按键序列");
    await userEvent.type(keys[1] as HTMLElement, "g s");
    await userEvent.selectOptions(screen.getAllByLabelText("目标")[1] as HTMLElement, "audit");
    expect(screen.getAllByRole("alert")[0]).toHaveTextContent("相同");
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.clear(screen.getAllByLabelText("按键序列")[1] as HTMLElement);
    await userEvent.type(screen.getAllByLabelText("按键序列")[1] as HTMLElement, "g a");
    expect(onChange).toHaveBeenLastCalledWith(["g s=services", "g a=audit"]);
  });
});
