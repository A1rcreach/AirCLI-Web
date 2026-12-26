import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { NotifyMatcherSpec } from "../../contract/contract";
import { renderWithProviders } from "../../testing/render-with-providers";
import { WriteOnlySecretField } from "./WriteOnlySecretField";
import { shouldSendSecret } from "../../components/composite/write-only-secret";
import { MatcherEditor } from "./MatcherEditor";
import { validateMatchers } from "./matcher-validation";
import { CursorPager } from "./CursorPager";
import { AttemptTimeline } from "./AttemptTimeline";

describe("WriteOnlySecretField", () => {
  it("hasSecret=true 时只展示已配置与留空提示，不预填输入，支持进入替换与取消保持原密钥", async () => {
    const user = userEvent.setup();
    const values: string[] = [];

    function Harness() {
      const [val, setVal] = useState("");
      return (
        <WriteOnlySecretField
          hasSecret
          label="签名密钥"
          value={val}
          onChange={(next) => {
            values.push(next);
            setVal(next);
          }}
        />
      );
    }

    await renderWithProviders(<Harness />);
    expect(screen.getByText("已配置")).toBeInTheDocument();
    expect(screen.getByText("留空保持原密钥不变")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "替换密钥" }));
    const input = screen.getByLabelText("签名密钥") as HTMLInputElement;
    expect(input.type).toBe("password");
    expect(input.value).toBe("");

    await user.type(input, "new-secret");
    expect(input.value).toBe("new-secret");

    await user.click(screen.getByRole("button", { name: "取消替换（保持原密钥）" }));
    expect(values[values.length - 1]).toBe("");
    expect(screen.getByText("已配置")).toBeInTheDocument();
  });

  it("shouldSendSecret 正确识别留空语义", () => {
    expect(shouldSendSecret("")).toBe(false);
    expect(shouldSendSecret("   ")).toBe(false);
    expect(shouldSendSecret("tok-123")).toBe(true);
  });
});

describe("MatcherEditor", () => {
  it("支持编辑 pattern 字段与 = / != / =~ / !~ 运算符，并实时校验非法正则与空标签名", async () => {
    const user = userEvent.setup();
    const latest: { specs: readonly NotifyMatcherSpec[] } = {
      specs: [{ name: "topic", op: "=~", pattern: "[invalid" }],
    };

    function Harness() {
      const [specs, setSpecs] = useState<readonly NotifyMatcherSpec[]>(latest.specs);
      return (
        <MatcherEditor
          label="匹配条件"
          value={specs}
          onChange={(next) => {
            latest.specs = next;
            setSpecs(next);
          }}
        />
      );
    }

    await renderWithProviders(<Harness />);
    expect(screen.getByRole("alert")).toHaveTextContent("正则表达式语法无效");

    const patternInput = screen.getByLabelText("第 1 条匹配值");
    await user.clear(patternInput);
    await user.type(patternInput, "monitor\\..*");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(latest.specs[0]?.pattern).toBe("monitor\\..*");

    await user.click(screen.getByRole("button", { name: "添加条件" }));
    expect(latest.specs).toHaveLength(2);
    expect(validateMatchers(latest.specs)).toHaveLength(1);
    expect(validateMatchers(latest.specs)[0]?.code).toBe("empty_name");
  });
});

describe("CursorPager", () => {
  it("根据 hasPrev / hasNext 控制按钮状态并透传回调", async () => {
    const user = userEvent.setup();
    const onPrev = vi.fn();
    const onNext = vi.fn();
    const onReset = vi.fn();

    await renderWithProviders(
      <CursorPager
        page={2}
        itemCount={25}
        hasPrev
        hasNext
        onPrev={onPrev}
        onNext={onNext}
        onReset={onReset}
      />,
    );

    expect(screen.getByText("第 2 页 · 本页 25 条")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "上一页" }));
    await user.click(screen.getByRole("button", { name: "下一页" }));
    await user.click(screen.getByRole("button", { name: "回到首页" }));
    expect(onPrev).toHaveBeenCalledTimes(1);
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});

describe("AttemptTimeline", () => {
  it("渲染尝试序号、状态码、耗时与错误摘要", async () => {
    await renderWithProviders(
      <AttemptTimeline
        now={1700000100 * 1000}
        attempts={[
          {
            id: "att-1",
            delivery_id: "del-1",
            attempt: 1,
            outcome: "failed",
            status_code: 502,
            error: "bad gateway",
            latency_ms: 185,
            at: 1700000050,
          },
          {
            id: "att-2",
            delivery_id: "del-1",
            attempt: 2,
            outcome: "sent",
            status_code: 200,
            latency_ms: 42,
            at: 1700000090,
          },
        ]}
      />,
    );

    expect(screen.getByText("#1")).toBeInTheDocument();
    expect(screen.getByText("502")).toBeInTheDocument();
    expect(screen.getByText("bad gateway")).toBeInTheDocument();
    expect(screen.getByText("#2")).toBeInTheDocument();
    expect(screen.getByText("42 ms")).toBeInTheDocument();
  });
});
