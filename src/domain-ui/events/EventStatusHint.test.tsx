import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../../testing/render-with-providers";
import { createTestEventStream } from "../../events/testing";
import { EventStatusHint } from "./EventStatusHint";

describe("EventStatusHint 事件流提示", () => {
  it("live 与 connecting 时不渲染提示", async () => {
    for (const status of ["live", "connecting"] as const) {
      const { unmount } = await renderWithProviders(<EventStatusHint />, {
        eventStream: createTestEventStream(status),
      });
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      unmount();
    }
  });

  it("reconnecting / done / error 分别展示对应状态提示文案", async () => {
    const expected = [
      ["reconnecting", "实时更新已中断，正在重连…"],
      ["done", "实时更新已结束"],
      ["error", "实时更新连接异常"],
    ] as const;

    for (const [status, text] of expected) {
      const { unmount } = await renderWithProviders(<EventStatusHint />, {
        eventStream: createTestEventStream(status),
      });
      expect(screen.getByRole("status")).toHaveTextContent(text);
      unmount();
    }
  });
});
