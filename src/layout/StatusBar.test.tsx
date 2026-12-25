import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithProviders } from "../testing/render-with-providers";
import { createTestEventStream } from "../events/testing";
import { StatusBar } from "./StatusBar";
import type { EventStreamStatus } from "../events";

describe("StatusBar 事件流状态映射", () => {
  const cases: ReadonlyArray<[EventStreamStatus, string]> = [
    ["live", "事件流 · 实时"],
    ["connecting", "事件流 · 连接中"],
    ["reconnecting", "事件流 · 重连中"],
    ["done", "事件流 · 已结束"],
    ["error", "事件流 · 连接异常"],
  ];

  for (const [status, expectedText] of cases) {
    it(`状态为 ${status} 时显示「${expectedText}」而非误显为重连中`, async () => {
      const eventStream = createTestEventStream(status);
      await renderWithProviders(<StatusBar />, { eventStream });
      expect(screen.getByText(expectedText)).toBeInTheDocument();
      if (status !== "reconnecting") {
        expect(screen.queryByText("事件流 · 重连中")).not.toBeInTheDocument();
      }
    });
  }
});
