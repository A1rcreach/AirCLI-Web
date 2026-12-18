import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { ShortcutProvider } from "./ShortcutProvider";
import { useShortcut, useShortcutBindings } from "./shortcut-context";

function ShortcutHarness({ onPalette, onGoServices }: { onPalette: () => void; onGoServices: () => void }) {
  useShortcut("palette", "mod+k", onPalette);
  useShortcut("go-services", "g s", onGoServices);
  const bindings = useShortcutBindings();
  return (
    <div>
      <input aria-label="输入框" />
      <span data-testid="count">{bindings.length}</span>
    </div>
  );
}

describe("ShortcutProvider 全局快捷键分发器", () => {
  it("支持组合键与双键序列分发，并在焦点位于可编辑控件时抑制无修饰序列", () => {
    const onPalette = vi.fn();
    const onGoServices = vi.fn();
    render(
      <ShortcutProvider>
        <ShortcutHarness onPalette={onPalette} onGoServices={onGoServices} />
      </ShortcutProvider>,
    );

    expect(screen.getByTestId("count")).toHaveTextContent("2");

    const input = screen.getByLabelText("输入框");
    fireEvent.keyDown(input, { key: "g" });
    fireEvent.keyDown(input, { key: "s" });
    expect(onGoServices).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: "k", ctrlKey: true });
    expect(onPalette).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document.body, { key: "g" });
    fireEvent.keyDown(document.body, { key: "s" });
    expect(onGoServices).toHaveBeenCalledTimes(1);
  });
});
