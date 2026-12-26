import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { UILocaleProvider } from "./ui-locale";
import { useUILocale } from "./ui-locale-context";

function Probe() {
  const labels = useUILocale();
  return (
    <div>
      <span data-testid="close">{labels.dialogClose}</span>
      <span data-testid="hold">{labels.confirmHoldHint("1.5")}</span>
      <span data-testid="remove">{labels.fieldListRemove("eth0")}</span>
    </div>
  );
}

describe("UILocaleProvider", () => {
  it("零 Provider 时提供默认英文无障碍文案", () => {
    render(<Probe />);
    expect(screen.getByTestId("close")).toHaveTextContent("Close");
    expect(screen.getByTestId("hold")).toHaveTextContent("Hold for 1.5s to confirm");
    expect(screen.getByTestId("remove")).toHaveTextContent("Remove eth0");
  });

  it("支持局部覆盖并继承未覆盖的默认文案", () => {
    render(
      <UILocaleProvider labels={{ dialogClose: "关闭窗口" }}>
        <Probe />
      </UILocaleProvider>,
    );
    expect(screen.getByTestId("close")).toHaveTextContent("关闭窗口");
    expect(screen.getByTestId("remove")).toHaveTextContent("Remove eth0");
  });
});
